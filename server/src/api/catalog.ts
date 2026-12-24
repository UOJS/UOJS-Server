import type { Area } from './access.ts';

/**
 * The public face of every read and action the server offers.
 *
 * The admin panel and the API run the same functions (admin/admin-api.ts);
 * this table says, for each one, which scope a key needs and what to send.
 * A test checks that nothing exists there without an entry here, so a new
 * capability cannot reach the API without someone deciding who may use it.
 *
 * The API's address for an entry is its panel path with "/api" replaced by
 * "/v1": "/api/accounts/ban" is POST /v1/accounts/ban.
 */
export interface Endpoint {
  /** The scope area a key needs: "<area>:read" for a GET, "<area>:write" for a POST. */
  area: Area;
  summary: string;
  /** What to send: query parameters for a GET, JSON fields for a POST. */
  params?: Readonly<Record<string, string>>;
  /** Only the signed-in admin panel may use it, never a key. */
  panelOnly?: true;
  /** Scopes it needs besides its area's, given by name ("update"). */
  needs?: readonly string[];
}

/** The map a spot or a read is of. */
const map = {
  map: 'optional: the map, by number (0 Felucca, 1 Trammel, 2 Ilshenar, 3 Malas, 4 Tokuno, 5 Ter Mur), one the world has open; Felucca if not said',
};
const spot = { ...map, x: 'tile X', y: 'tile Y' };

export const CATALOG: Readonly<Record<string, Endpoint>> = {
  // ---- reads (GET) ----
  '/api/session': { area: 'server', summary: 'Who is signed in to the panel.', panelOnly: true },
  '/api/status': {
    area: 'server',
    summary:
      "Counts (`ships` apart from `houses`), tick and save timings, memory, the map (Felucca's) and loaded content; every map the world has open (`maps`: `id`, `name`, `width`, `height`, and whether it can be drawn, `drawable`); the world's era; the backup to be restored at the next start, if one is asked for; the login service, as /login-service has it; how many changed settings wait for a restart (`pendingRestart`); how many help pages are in the queue (`pagesWaiting`) and the newest one's number (`pagesNewest`), both null where no script offers the help menu; whether the shard may be shut down from the panel and the API (`canShutDown`) and restarted (`canRestart`); whether a login service runs it (`runByService`), when it is started again from that service's Login service page; the restart or shutdown counting down (`countdown`: its `kind`, restart or shutdown, when it ends, `at`, the `secondsLeft`, the `reason`, who began it, `by`, and whether the daily restart did, `daily`; `postponed`, why it was put off where the world could not be saved as its time came, tried again each minute, else null), or null; and the daily restart (`dailyRestart`: its `time`, \"HH:MM\" by the server machine's clock, when the `next` one is, `warnMinutes` and `skipWithPlayers`), or null where there is none; `save.failing`, saves failing since (`message`, `diskFull`, `since`, how many `times`), or null; and `disk`, the room on the world's drive as last read (`freeMb`, `totalMb`, `low`, `why`: limit or backups, `limitMb`, the newest backup's `backupMb`, `checkedAt`; `path` and `parts` are /storage's), or null where it cannot be read.",
  },
  '/api/login-service': {
    area: 'server',
    summary:
      'The login service this shard shares its accounts and firewall with, or null for a shard that keeps its own: its address for shards, whether it is connected (and `problem`, why not), and the shards on it, each with its address, port, era (`era` its key, `eraName`), and players, `here` for this one.',
  },
  '/api/version': {
    area: 'server',
    summary:
      'The version of UOJS this shard runs (`commit`, `short`, and `source`: git, image or archive, null where it cannot be told), a commit `downloaded` since it started, or null, and `updates`: its `state` (current, behind, unlisted, unknown, waiting, failed, off or hosted), how many versions `behind` it is, the version `running`, the `newest`, the `newer` ones (20 at most; each with `commit`, `short`, `date` and `subject`), when they were last read (`checkedAt`) and the `problem` if they could not be. Asking has the newest versions read from GitHub when they were last read over six hours ago. With `update`, how updating from the panel stands, as /update gives it.',
  },
  '/api/server/reach': {
    area: 'server',
    summary:
      'Where players reach this shard: its `port`, the address it listens on (`listensOn`), the address players are sent to after logging in (`sentTo`), whether the check from outside is `offered` (not on a hosted shard), and the `last` check, as /server/reach-check gives it, or null.',
  },
  '/api/storage': {
    area: 'server',
    summary:
      "The room on the drive the world is on, and what in the data folder takes it: `disk` (`freeMb`, `totalMb`, the data folder as `path`, null on a hosted shard, whether it is `low` and `why`: limit, under the Warn when free space is under setting's `limitMb`, or backups, under three times the newest backup's `backupMb`; `checkedAt`; and `parts`, each thing in the data folder with its `name` and `mb`, the largest first), or null where the drive cannot be read; `saving`, saves failing since (as /status's `save.failing`), or null; and `backups`: how many there are (`count`), how many are kept (`keep`) and their `copies` in a second folder, as /backups has them. Read when asked, and kept a minute.",
  },
  '/api/update': {
    area: 'server',
    summary:
      "How updating UOJS from the panel stands on this shard (/version has it too, as `update`): whether Update now is `offered` (and `why` not: a host's shard, one on a login service, a Docker or zip copy, or the setting allowPanelUpdate off), whether the one asking `mayStart` it (the shard's Owner, or a key), whether the shard `comesBack` by itself after its restart, the `players` in the game, whether the run under way is `cancellable`, and the `run` under way or the last: its `state` (running, restarting, done, failed or cancelled), `by`, `startedAt`, `finishedAt`, the commits `from` and `to`, how many versions `newer`, its `steps` (check, backup, files, install and restart, each with its `label`, `state`: waiting, running, done, failed or skipped, and `detail`), the `problem`, the `changedFiles` that kept it from updating, `inSeconds`, `restartAt` and its `logFile` in the data folder's logs.",
  },
  '/api/onboarding': {
    area: 'settings',
    summary:
      "The shard's first setup: how far it has come, and what each page chooses from (the eras, the client folders found, the content folder, this machine's addresses, what can be raised in the world, the staff and backups). On a shard a host runs for a customer (`hosted` true) `steps` has no `connect`, `connect` is null and no client folders are looked for.",
    panelOnly: true,
  },
  '/api/era': {
    area: 'server',
    summary:
      "The world's era, every era with how far the server has come with it (built, in development, planned), whether the world may move to it (`canMove`, or `why` not) and what a world loses coming to it (`ends`: High Seas ends the factions), the client its content needs (`client`: 7.0.9.0 for High Seas, 7.0.45.65 for Time of Legends, 7.0.61.0 for Endless Journey), and the world's moves between eras with the backup kept before each; the maps the server knows (`maps`: each with the era it comes with, `since`, whether the client folder lacked its files, `missing`, and whether the world has it `open`, as Ter Mur from Stygian Abyss), and where a new character may start now (`startCities`: `city`, `building` and `map`; a gargoyle in the Royal City where it is offered).",
  },
  '/api/metrics': {
    area: 'server',
    summary:
      'The last hour of players, creatures, longest tick and memory, one sample every five seconds.',
  },
  '/api/performance': {
    area: 'server',
    summary:
      'What is taking the server\'s time. The profiler\'s `settings` (`enabled`, and from how many milliseconds a call\'s own time (`slowCallMs`), a tick (`slowTickMs`) and a stall of the whole process (`stallMs`) count as slow) with their `limits`; the game loop\'s `tick` (`ms` it is meant to take, `lastMs`, `worstMs`, `missed`), the last and worst `save`, with where the last save that wrote anything spent its time (`lastParts`: `check`, `items`, `characters`, `creatures`, `other`, `scriptData`, then `handOver` to the thread that writes it, or `write` and `commit` where the game\'s thread did, in ms) and how many changes it had (`lastCounts`), and the world database\'s `checkpoints` (`apart` true while they are done off the game\'s thread every `everyMs`, `runs`, `lastMs`, `worstMs`, `walPages` in the -wal file at the last and `copiedPages` of them, and why they `stopped` if SQLite does them inside saves on the game\'s thread again), and how saves are written to disk (`writing`: `apart` true while that is done off the game\'s thread, `runs`, `lastMs` and `worstMs` from a save gathered to its being on disk, and why it `stopped`); how late the event loop ran what was due over the last minute (`eventLoop`: `meanMs`, `p99Ms`, `maxMs`); the labels that took the most time of their own (`top`: `minute`, `tenMinutes` and `sinceStart`, each a list of `label` (as "system creatures, a timer", "packet 0x02", "event player.join", "timer combat", "save", "garbage collection"), `calls`, `selfMs` its own time, `totalMs` with what it called, `maxMs` its longest call); the same over ten minutes by whose work it is (`owners`: `owner`, `calls`, `selfMs`); the slow work seen, newest first (`slow`: `time`, `kind` tick, call or stall, `ms`, `label`, `about` where known, `within` the labels that took most of a tick or stall, `repeats` within a minute and `worstMs`, and for a stall `cpuMs`, the processor time the game\'s thread used over the span checked (`sampledMs`), far less than it when it was waiting on the machine rather than working, and `freeMemoryMb`, the machine\'s memory free, with the same of the worst repeat in `worst`); a CPU profile `recording` under way (`endsAt`, `seconds`) or null, and the `recordings` kept, newest first (`name`, `time`, `seconds`, `busyPercent`, `top`: the functions that took the most time of their own, each `function`, `where`, `selfMs`, `percent`).',
  },
  '/api/performance/recording': {
    area: 'server',
    summary:
      "One CPU profile recording, as a .cpuprofile file Chrome's DevTools load (Performance, Load profile).",
    params: { name: 'the recording, by the name /performance gives it' },
  },
  '/api/players': {
    area: 'players',
    summary:
      "Everyone in the game now, with position (the `map` and the tile), health, address and their client's encryption (`encryption`: none, or the kind its version has: `twofish` from 2.0.4; `2.0.3`, `blowfish`, `1.25.36` or `old` before); and those whose connection has closed who linger in the world a while (lingering).",
  },
  '/api/accounts': {
    area: 'accounts',
    summary:
      "Every account with its characters, role and whether it is banned (a timed ban run out is not) or online; its ban (`ban`: `by`, `at`, `reason`, and `until`, null for good; null when not banned) and how many times it has been warned (`warnings`); staff's comments and tags on it; the addresses it has logged in from (first the one it was made from) and any it is kept to (`restrictions`); and the address it is in the game from now; and from Time of Legends its gold on this shard (`gold`, in whole gold, a platinum being a billion; null where account gold is not in use); its `kind` on this shard (`full`, or `endless` for Endless Journey's free account, whose limits a world of Endless Journey or later heeds) and when a character of it was last in the game here (`lastSeen`, an ISO time, or null). With `limit`, a page of them in place of the whole list: `accounts`, the `total` matched, `offset` and `limit`, how many the search finds in each filter (`counts`: `all`, `online`, `staff`, `banned`), and the shard's `accountsInAll` and `charactersInAll`.",
    params: {
      q: "optional: part of an account's name, a character's name, or an address it has logged in from or is in the game from",
      account: 'optional: one account, by its whole name (any case)',
      filter: 'optional: all (if not said), online, staff or banned',
      alsoStaff:
        "optional: account names, separated by commas, counted as staff too (the login service's admins, whom a shard keeps no role for)",
      offset: 'optional: how many to skip, 0 if not said',
      limit: 'optional: how many to give, 1 to 200; given, the answer is a page (see above)',
    },
  },
  '/api/security': {
    area: 'accounts',
    summary:
      'The firewall (each entry with who added it, when, and why); the addresses whose failed logins are slowing them down, with how many and how long the next waits (on a shard with a login service, those at the service too, and throttledMissing saying why not when it cannot be asked); every address accounts have logged in from, with the accounts made from it and the others used from it, and whether the firewall blocks it; and the limits set.',
  },
  '/api/characters': {
    area: 'characters',
    summary: 'Every character, online or not.',
    params: { q: 'optional: part of a name' },
  },
  '/api/character': {
    area: 'characters',
    summary:
      "One character in full (what staff have done to their account, `moderation`: its `warnings`, whether `banned` and its `ban`, the newest 30 steps of its `history` as GET /accounts/history gives them and how many `steps` in all; null for no account; where they are, `map`, `x`, `y` and `z`, in the world now or where they logged out; with their virtues (`virtues`: `virtues`, each with its `virtue`, `points`, `path` (Seeker, Follower, Knight or null) and `most`; from Time of Legends the Humility Hunt they are on, `hunt` (whether `ending`) or null, the Spirituality `shield` on them (who gave it, `by`, its `reduction`, the `pool` left and `secondsLeft`) or null, and the pets they `embraced` with Humility, each with its `regen` and `secondsLeft`), and from High Seas their arena stats (`arenas`: `survival` and `team` wins, losses and draws, `kills`, `deaths`, whether `openStats`), their Fire Casino chips (`casinoChips`), their Treasures of Doom `points` and Artifact `count` (`treasuresOfDoom`), from Time of Legends their Treasures of Kotl City `points` and `count` (`kotlCity`), their Treasures of the Sorcerer's Dungeon `points` and `count` (`sorcerersDungeon`), from Endless Journey their Rising Tide doubloons (`risingTide`: `doubloons`), their Treasures of Khaldun `points` and Artifact of the Cult `count` (`treasuresOfKhaldun`) and how far along Going Gumshoe they are (`goingGumshoe`: its `clues` documented of twelve, the `headstones` read and whether `cipherFound`) and the account vaults their account rents on this shard (`accountVaults`: `vaults`, each as GET /api/world's accountVaults lists it, and the account's vault `tokens`), the anniversary gifts they have had by year (`anniversaryGifts`: of 9, 12 to 24), the holiday gifts they have had by year (`holidayGifts`: of 2014 to 2019), the bulk orders each trade's vendors keep for them (`bulkOrderCache`: `Blacksmith` and `Tailoring`, each its `count` of three and when the next comes, `nextAt`), each null where its script is not running, their account in the veterans' rewards program (`veteranRewards`: its `level`, how many `chosen` of the `most`, those `left`, whether they had Mondain's Legacy's half-year `statReward` and whether it is `statRewardDue`, the veterans' `titles` its age has reached from High Seas, and the rewards it `mayChoose` now, each with its `id` in GET /api/world's list, `kind` and `year`; null offline), their Clean Up Britannia points (`cleanupPoints`), their Vice vs Virtue standing (`vvv`: whether `active`, their `silver`, `resigningUntil`, whether a `participant`, their `score`, `kills`, `deaths`, `assists`, sigils `stolen` and `returned`, traps `disarmed`, and their `totalKills` and `totalDeaths`; null if never in it), their City Loyalty (`cityLoyalty`: each loyalty city's love, hate, neutrality and rating, their citizenship, titles, a governor's title, the trade deal they use, and their trade orders delivered, fenced and given up), where the scripts keep them, their guild with their rank and title, their paperdoll profile, their page in the help queue and whether they may page, their chat channel, their ethic with its life force, from Lord Blackthorn's Revenge on which of Publish 16's specialization books they have read and whether their mining tools dig stone too (`specializations`: glassblowing, masonry, sandMining, stoneMining, from Stygian Abyss basketWeaving, mechanicalLife and gemMining, mineStone, and from Stygian Abyss whether they dig gems too, mineGems), and from Mondain's Legacy on whether they have learnt Spellweaving, their arcane focus and what the art has on them, and every recipe scroll with whether they have learnt it, `recipes`, and their own points for each Community Collection with the reward titles they have been given and the one they show, `collections`, and the item sets they wear pieces of, each with its pieces worn and whether it is whole, `itemSets`, and their points towards a virtue artifact with an Ankh Pendant's hour and a sculpture's luck, `virtueArtifacts`; and from Stygian Abyss on their power in Mysticism, its skill and the better of Focus and Imbuing together, and what the art has on them now, each by name with its seconds left and its amount, `mysticism`: Stone Form, Sleep or Mass Sleep, Spell Plague, Enchant with its hit spell, an immunity to Purge Magic, the wait before another spell stone), their loyalty to the Gargoyle Queen in points and its rank, Enemy to Noble (`queensLoyalty`), and whether they have done the Sacred Quest and may pass into the Abyss (`sacredQuest`), their titles (`titles`: their champion titles' `points` by spawn, the `harrower` title's count, whether `shown` before Stygian Abyss and the `titles` they hold; whether the titles `menu` is of the era, what is `chosen` in each place, the `paperdoll` title as it reads, the `spawns`, and, while they are in the game, the titles they may choose in each place, `offered`: `prefix`, `suffix`, `champion`, `overhead` and `subtitle`, each a list of `value` (as POST /characters/title takes it) and `words`), and their mastery (`masteries`: the one they are on, `current`, with its `title`, how far each is `learned`, the `songs` they have going with whom each reaches, its upkeep and rounds, the songs `on` them and whose, the Virtuoso's bonus `virtuoso` with its seconds left and the wait before it again, and the masteries `available` in the era; from Time of Legends the seconds before they may switch again, `switchWaitSeconds`, the `passives` they hold with each one's `value`, and their `abilities`: those `going` (each `ability`, `target`, `secondsLeft`, `upkeep` and a Combat Training's `training`), those `on` them and whose, the move `readied`, the `waits` before each again, and whether in the white tiger's form, `whiteTiger`); and from High Seas on their standing with the fishmongers (`fishing`: `reputation`, their `orders` with each line's fish, wanted and had, and the fish `pies` they are under and until when), and their points of the revamped dungeons (`dungeonPoints`: `shame` and `voidPool`), and from Time of Legends their account's gold on this shard (`accountGold`: all of it in `gold`, as `platinum` and the `remainder`, and their own `secure` account; null before)): their race (human, elf or gargoyle), stats, skills, armour rating, the weapon in hand (with its `reach` now: a thrown weapon's, from Stygian Abyss on, by their strength), weight carried and its limit, murder counts and criminal flag, what they wear and carry, and their state for now (hidden, poisoned, paralysed, from Stygian Abyss on a gargoyle's flying and the points of Battle Lust on them, `battleLust` (null before), casting, fighting, bandaging, what magic has done to their stats, what wards they have and any disguise, with the seconds of play a disguise kit's has left), from Mondain's Legacy on the buff and debuff icons by their status bar (`buffs`: each by the client's number and its name, its title and description in the client's words by number, what fills their blanks, and the seconds left, null for one that does not count down), their pets and what they have summoned, whether staff have them in jail (`jailed`: `by`, `since`) and a release owed them as they next log in, for one released while logged out (`releaseOwed`: `by`, `since`), and for a thief the players they stole from, or tried to, who may attack them freely until they die (`permaFlaggedBy`: each `serial` and `name`), and from High Seas their New Magincia messages, soonest to expire first (`maginciaMessages`: each one's `id`, its `title` and `body` as the client's words by number or as words, the `args` filling the body's blanks, the `text` (`title`, `body`) as the client shows it where the server has the client's words, null where not, and when it came, `at`, and goes, `expires`; null where the new-magincia script is not running).",
    params: { serial: 'the character serial' },
  },
  '/api/world': {
    area: 'world',
    summary:
      "Spawners, houses, Khaldun's moving parts in Felucca (`khaldun`: whether Felucca is `open`, the `pieces` there are and how many are `placed`, and whether the stone over the lever and the great door are up, `stoneUp` and `doorUp`), from High Seas the arenas (`arenas`: each arena by `key` with its `name`, `map`, whether `open` and `raised`, its `stone`, `banners`, whether its `manager` stands, the `duel` being fought, those `pending` and `booked` (each with its `host`, `stage`, `rules`, `teams` and `secondsLeft`), and its `rankings` by mode), Fortune's Fire Casino (`fireCasino`: whether `placed`, its `cashiers`, `dealers` and `waitresses`, the `players` in the game holding chips, and its `ledger` of chips `sold` and `cashed` and each game's `played`, `bet` and `paid`), the Huntmaster's Challenge (`huntmaster`: the `month`, what is `placed`, the trophy displays `standing`, the `leaders` of each of the era's species (from Time of Legends Publishes 91, 95 and 98's beasts too, from Endless Journey Publishes 102, 109 and 111's; each with its `since` and `publish`) with their `measurement`, when `killed` and where, the `unclaimed` points, the `permits` out and the era's `rewards`, each with its `since`, `publish` and a recipe's `recipe`), from Age of Shadows the dungeons' stealable artifacts of the era (`stealableArtifacts`: each dungeon's `key`, `name`, `since`, whether `placed`, how many are `standing` of the `total`, and its `items`, each one's `kind`, `since`, `map`, place `at`, whether `standing` and `backInHours` once stolen) and from Time of Legends Doom's rework (`doomRework`: whether `active`, the fifteen `rewards` and how many of each were `given`, the `blood` of the Dark Father given, Vrulkax (`vrulkax`: whether `standing`, his `serial` and place `at`) and how many things he has `converted`; null before), the Treasures of Doom (`treasuresOfDoom`: its `setting`, whether `running`, its `season`, whether `placed`, whether Carey, Elizabeth and Owain stand, the clay `vases`, `nextVase`, and the `players` with points, their count and chance), vendor search (`vendorSearch`: whether `open`, the `vendors` and `goods` searched, and the vendor `maps` out, each with its holder, vendor, item, whether still `forSale`, when it `expires` and its way back), Honesty (`honesty`: whether its lost items are `enabled`, the `target`, how many are `lying` and `carried`, `byFacet`, the `boxes`, those `returned` to a box, a home town box or an owner, and those `expired`), the Ritual (`theRitual`: whether its tiles are `placed`, which `givers` stand, the Night Terrors, and the `players` at the Crystal Lotus), the bulk order vendors bribed (`bulkOrders`: each vendor's `trade`, greed `multiplier`, `recentBribes` and `watchedUntil`, and the bribes `pending`), Clean Up Britannia (`cleanup`: its officers and their towns, barrels waiting to be counted, stewards, and the players in the game with points; from Endless Journey the Britain Commons' points `exchange`: its `stone` and the `accounts` holding points in it), Vice vs Virtue (`vvv`: whether the Silver Traders are `placed` and how many `traders`, how many `members` and `participants`, the `cities` with whether each is `exempt`, `cooldownEnds` before the next battle, the `battle` being fought (its `city`, `startedAt`, `endsAt`, its `sides` by score with their `silver`, `kills`, `deaths`, `returned` and `players`, the lit `altar`, the `sigil` hidden or taken, how many `traps` and `turrets`, and its last `messages`), and the `top` ten members), the loyalty cities (`cityLoyalty`: whether their stones and people stand, the election months, and each city's governor, governor-elect, term, treasury, trade deal, trade orders delivered, citizens, announcement and election with its candidates; the trade orders being carried), the ships on the water (`ships`, apart from the houses: each with its `serial`, `kind`, `sort`, `name`, `owner`, place and `facing`, whether `moving`, who pilots it and who is `aboard`, its `hold`, its plotted `course`; from High Seas its `hits`, `hitsMax`, `damage` and whether `scuttled`, and a galleon's `hue`, `paint`, `access` and `cannons`, each with its `serial`, `size`, `position`, the way it points (`facing`), whether `cleaned`, `charged`, `primed` and `ready`, its `ammo`, `hits` and `damage`) and the corpses of players (each with its `map`), the kinds of ship the era has and how many are dry docked (`boats`), from High Seas the Sea Market (`seaMarket`: its people placed, its docking time limit, the dockmaster's shipping crates and the ships moored there), from High Seas the sea's fishing (`seaFishing`: the lobster `traps` in the water with owner, place, bobs, catch and bait; who is `eating` which fish pies; `bosses`, the `charybdis` search with its place, state (found, risen, slain) and hours left, `charybdisNextInHours`, Corgul's `altars` on each facet with their state (ready, raised, slain), `island`, minutes left, Corgul and his helpers standing, and each `osiredon` alive; `fishmongers`, how many are placed and standing, and every order out) and the ship cannons (`cannons`: the light and heavy kinds with their deeds, reach and powder charges, the ammunition by size and sort with its harm, and how many cannons stand; from Endless Journey the culverin, carronade and blundercannon, their ammunition of no size, the magazine's limits, PREP's and the fuse's seconds and how many High Seas things were converted), from High Seas the pirates' and merchants' ships (`npcShips`: whether they `sail`, the stretches of sea they sail (`zones`, each with its `key`, `sort`, `map`, `rect`, `publish`, how many `ships` and the `most`), each ship with its `serial`, `sort`, `zone`, `kind`, place and `facing`, its `captain` (`serial`, `name`, `hits`, `hitsMax`, whether `captive`), the pirate's name in the client's words (`pirateName`: `adjective`, `noun`, `name`), how many `crew`, its `bounty`, whom it is `fighting`, whether `moving` and when it `sinksAt`; the `bounties` on the board; the bounty `hunts`, each with its `hunter`, galleon `ship`, `captive` and `helpers`; and how many `boards` stand; and each of `ships` says `npc`: pirate, merchant or null), from High Seas the revamped dungeons (`shame`: whether `placed`, each Guardian's Altar on each facet with its `level`, `guardian`, `cost`, `state` (ready, raised or resting), `summoner`, `minutesLeft` and `restSeconds`, each cave troll wall with whether `standing`, its `troll` and `downSeconds`, and how many are `tainted`; `wrong`: whether `placed`, each facet's maze walls, barred doors, treasure chests (and how many locked) and enchanted items in them and bedrolls, `bedrollsInMinutes`, each stealable artifact with whether `standing` and `backInHours`; `voidPool`: each facet's battle, whether `ongoing`, its `wave`, `stage`, `army`, `walls` left, `startsInMinutes`, how many are `out`, each one's `score`, the `bestWave`, the `bestSingle` and `overall` scores, the `topBattles`, the third level's areas (`level3`: `army`, `out`, `refillsInSeconds`) and whether `cora` stands or when she comes (`coraInMinutes`); Vela's `rewards` with their `points`; and how many `fishSchools` each facet has), the towns of one map and whether they are guarded, where the creatures of that map are (`map`, Felucca if not said), the town criers' news, the camps standing, the dungeons' treasure chests (`treasureChests`: how many `points` keep them, how many are `standing`, and how many of those are `opened` and going), what the world's spawns keep that is not a creature, seen as spawners (`itemSpawners`: each a point's treasure chests of a level or a field's crop, with its string `id`, `kind`, the `count` it keeps, how many are `standing` (and of chests `opened`), where it is and its `range`, and its `respawnSeconds`), and the player vendors and barkeepers (from High Seas a vendor out of gold with `unpaidSince`, when it ran out; it leaves an hour after); from Mondain's Legacy on its quests (`mlQuests`: how many quests, chains, givers and starting items there are, how many givers stand in the world, how many of them are escorts (the town escorts among them) and how many of those are being led, and who holds which) heritage (`heritage`: Darius's and Nedrick's lessons, where they stand, and whose race window is open), New Haven (`newHaven`: whether the era has it, which Haven Trammel's map has, how many of its skill trainers there are and stand in the world, the areas where their apprentices learn faster, and each apprentice in the game with their quests' skills and whether they are in its area now), from High Seas on New Magincia (`newMagincia`: `lottery`, whether the era has it, which Magincia the map files have (`map`: `old magincia`, `new magincia` or null), the days a lottery runs, each housing plot on each facet with its `plot`, `map`, `facet`, whether of the `north` end, ticket `price`, `state` (lottery, ended, won, leased or free), when its draw is (`endsAt`), `tickets` sold and `entrants`, its `winner` and when the writ runs out (`expiresAt`), how many `gardeners` stand and characters have `messages` waiting; `bazaar`, each stall on each facet with its `stall`, `map`, `facet`, `owner`, `shop`, `broker` (commodity or animal), `endsInHours`, `bids` and `topBid`, the broker's `balance` and `stock`, and how many bid for the `nextAvailable` stall, what the warehouse has `stored` and how many `superintendents` stand), its minor artifacts (`mlArtifacts`: each with how many have been given since the server started, the named creatures and peerless bosses that give them, and the settings), the virtue artifacts (`virtueArtifacts`: whether the seven dungeons give them, which, and how many of each have been given), its item sets (`itemSets`: each with its pieces, the colour they turn while it is whole, what the whole set gives, and from Time of Legends the `slayer` it is while whole), the Community Collections (`collections`: each on each facet with its points, tier, the points it wants for its next tier, its daily loss and when it last lost it, and whether its box or representative stands; whether Sam is placed), the Cloak of Humility (`humility`: whether Gareth and the humble citizens are placed, how many stand, and who is on its last step) and its dungeons (`mlDungeons`: each open or shut, its ways in placed and the world's teleporters that are its way in, the Citadel's secret walls and switches, and the crystal field's crystals standing); from Stygian Abyss on Ter Mur's places (`terMur`: `shrine`, whether the Shrine of Singularity is placed and who in the game has done the Sacred Quest; `tombOfKings`, whether the tomb is placed, its chambers open, its flames out, whether the Arisen walk and how many are out; `miniChamps`, each of the Abyss's thirteen mini-champions with its place, its wave of how many, each kind's slain and come, and how many are out; `underworld`, whether the Underworld's secrets are placed, the vine walls burnt bare now, Flint's things lying and the goblin traps armed, Navrey (`alive`, `back`, each ruin's `seconds` and `state`, whether the roof is `raining`, how many `webs`), the experimental gems at work with their room, and how many wait a day at the maze's puzzle box and the Experimental Room; `quests`, Farmer Nash's weeds standing and growing back, how many in the game may buy Laifem's carpets, and the pets fed a treat or armor essence; `battleChickens`, every chicken coop placed with its place and the chickens it keeps (`id`, `owner`, `name`), and `eggsGrowing`, the eggs in secured incubators; `sutek`, whether Sutek's workshop is `placed`, how many of its `ingredients` lie, whether `sutek` stands and how many are `working` his recipe now; `niporailem`, whether Niporailem the Thief is `about`, where, his `hits` and `hitsMax`, the `spectralArmour` he has called up, and how many of his thrown `goldPiles` are still gold); the champion spawns (`champions`: each raised spawn's `id`, `type`, whether `active`, its `level` and `kills`), the kinds of spawn the era has (`championTypes`: each one's `key`, `name`, `champion`, the era it came with as `since`, its creatures by rank as `levels`, its `skull` and its `unique`, `shared` and `decorative` `artifacts`), the skills their scrolls of power are of (`championScrollSkills`, Throwing and Mysticism among them from Stygian Abyss), treasure hunting (`treasureMaps`: whether it is Publish 67's, `revamped`, from Stygian Abyss, and Publish 105's, `forgotten`, from Endless Journey; the `deepest` level and the `levels`' names; the `facets` maps are for, each with its `map`, `name` and whether `open`, and whether the Valley of Eodon has its own, `eodon`; how many dug-up `chests` stand; from Endless Journey who is `disarming` a chest's trap now, each `by`, `chest` and `level`, how many `ancientGuardians` are up, and the trap training kits' `kitPrice`), from Time of Legends the Valley of Eodon (`eodon`: its `bounds` on Ter Mur and Felucca, its macaw `nests` `placed` of the `spots` and how many are `bare` of their foil sheet for now, the `drops` given so far, `recipes` and `armour`, and the `recipes` and `armour` its creatures may give), the tribes of Eodon (`eodonTribes`: the six `tribes`, the `people` of each in the world as `warriors`, `shamans` and `chieftains`, and how often kin have joined a fight, `calls`), the Valley of One (`valleyOfOne`: whether of the `era`, its `nests` `placed` of those `wanted`, how many are `busy` with poachers and `resting`, its `enclosures` `placed` of those `wanted`, the tiger `cubs` `penned` and `freed` on their way home, the volcano's `lava` (its `stage`, 0 at rest, and the seconds to its `nextFlow`), and those `rescued`: `hatchlings`, `cubs` and `lavaRocks`) Shadowguard (`shadowguard`: whether `open` and `raised`, the `queue` of parties, each with its `leader`, `type`, `party` size and the instance `held` for it, the seventeen `instances` (each with its `index`, whether a `roof`, the `room` laid there, and its `encounter`: `type`, `phase` (preparing, running, bested or ending), `leader`, `participants`, how many are `inside`, `secondsLeft` and a line of `detail`), and how many were `bested`, `expired` and gave `artifacts`) and Hawkwind's foe of the day (`timeForLegends`: whether of the `era`, the `foe`'s kind and its `cliloc`, and the `secondsLeft` before another), the Myrmidex Threat (`myrmidexThreat`: whether of the `era` and `placed`, how many in the game are `pledged` to each side, the pits' `battle` (whether `active`, the `players` in it, each side's `waves` with their `slot`, `alive` and `of`, the `credit` of those in it with their `side` and `points`, the `victories` of each side, the seconds it has been empty (`emptyFor`) and the seconds before each banner's defenders may come again, `flagsRestFor`), the Kotl antechamber's `chambers` (how many `lit` `of` eight, whether `awake`, Zipactriotl's hit points, the `generators` `standing` and their `ignis`, and the seconds before it goes dark, `darkIn`), the `queen` (whether `alive`, her `hits`) and the villages' myrmidex `hills` (each `village` with how many are `standing` of its `most`)) and the Eodonian potions (`eodonianPotions`: the `plants` of the villages standing, by kind, and how many players are `drinking`), each null before, the Treasures of Kotl City (`kotlCity`: its `setting`, whether `running`, its `season` (`starts`, `days`), whether `placed`, whether `hal` stands, the `circuit` (its switches' `order`, how many `thrown`, `unsealedUntil`), the `wheels` (`turning`, `until`), the energy `tiles` (each row's `safe` tile, `shuffleAt`), the `stations` `powered` `of` eight, the `simulation` (`active`, `level`, `kills`, how many `out`, `endsAt`), the regal `chests` (`serial`, `hidden`, `locked`, `refillAt`), the automaton `statues` at each spot (`standing`, `awake`, `of`) and the `players` with points, their count and chance), the Kotl and blackrock automatons (`kotlAutomatons`: the `pets` in the world with their `master`, and the `broken`, each by its `head`, `owner`, `name` and `kind`), the Artisan Festival (`artisanFestival`: whether of the `era`, its `setting`, whether `running`, its `season` (`starts`, `days`), the `startCity` and the `cityGold` taken; its `round` (the `city` and `cityName` it is in, whether `claiming` the gifts or `done`, when the `festivalEnds` and `claimEnds`, the tree's `treeStage`, the `points` given and those the next stage needs, `toNext`, the cities `left`, the `entrants` with their `points`, the `winners` and whether each `claimed`, the `elf` and the `bag`, and its place); the cities it has been to, `history` (each `city`, when it `began`, the `gold` taken, `points`, `treeStage`, `entrants`, `winners` and how many `claimed`); and each city's `treasuries`), the Treasures of the Sorcerer's Dungeon (`sorcerersDungeon`: its `setting`, whether `running`, its `season` (`starts`, `days`), whether `placed`, whether the `researcher` stands, the `room` awake (its `index`, `boss`, `kills` of `toKill`, `troops` standing of the `most`, its `leader` with `serial`, `hits` and `hitsMax` once come, and `nextAt` when the next room wakes after a leader falls; null while not placed), the nine `rooms` (`index`, `boss`, `area`), how many jack o' `lanterns` lie and the `players` with points, their count and chance), from Endless Journey astronomy (`astronomy`: how many `constellations` and how many `discovered`, each of the four `periods` with its `constellations` and `discovered`, whether Willebrord's tent is `placed` (on `tentMap`) and `willebrord` stands, and the ledger's `discoveries`, each its `id`, `name`, who charted it (`by`, `byName`), `on`, its `period`, `ra` and `dec`), the Krampus encounter (`krampusEncounter`: its `setting` and `season`, whether `running`, the `ordersPerWave`, the `orders` counted and the `wave`, the `traders` with their `orders`, where Krampus is `coming` and when, and `krampus` standing with his `hits`, `guardians` and the minions he `called`; null where its script is not running), Forsaken Foes (`forsakenFoes`: its `setting` and `season`, whether `running`, the `fellowship` standing on each facet (`map`, the `adept` and the `cleanser`), the Mining `cooperative`'s merchants, the ethereal sand bought by each account since Corgul last fell (`sandBought`) and the shop's `rewards` with their `cost`; null where its script is not running), Jolly Roger (`jollyRoger`: its `setting`, whether `running` and `placed`, its `maps`, the `shrines` with the `fragments` laid at each and its `battle`'s `masters` (each one's `army`, `specialty`, whether `blessed`, its `henchmen` and `hits`), the `ghosts` walking, how the castle hall is dressed (`castleDressed`), and the `players` in the game with a part in it (their `title`, `fragments`, `armies`, `tabard` and `cloak`); null where its script is not running), Rising Tide (`risingTide`: its `setting`, whether `running` and `placed`, the `merchants` standing, the `doubloonCap`, the beacon `zones` (each `key`, `map`, `rect`, `most` and `beacons`), each plunderbeacon (`beacons`: its `id`, `zone`, `map`, `x`, `y`, `hits`, `hitsMax`, `gunners` alive, whether `vulnerable`, its `spawn`, whether `sinking`, and how many `strikers`), the `rewards` (`key`, `kind`, `name`, `cost` in doubloons, `batch`) and the `players` with `doubloons`), the Treasures of Khaldun (`treasuresOfKhaldun`: its `setting`, whether `running`, its `season` (`starts`, `days`), the camp's facet `campMap` and whether the `camp` is laid, whether `placed`, whether the `researcher`, `investigator` and `tinker` stand and how many `guards`, Khal Ankur's two `champions` (each `id`, `map`, whether `raised`, and `khalAnkur` with his `serial`, `hits`, `hitsMax`, whether `shielded` and his living `generals`, or null), the hidden `chests` (`serial`, `map`, `x`, `y`, whether `hidden` and `locked`, `goneAt` once opened), the `treatedPets` (`serial`, `name`, `master`, `secondsLeft`) and the `players` with points, their count and chance), Going Gumshoe (`goingGumshoe`: whether of the `era`, its `map`, whether `placed`, its `people` standing (`jasper`, `graveDigger`, `cryptologist`, `humbolt`), the trap `doors` (`town`, `keyword`, whether `found`, `hiddenAt`) and the `players` on it (`step` of four, `clues`, `headstones`, whether the cipher text is `found`)), the Town Cryer (`townCryer`: whether `active`, its News `articles` (each `key`, `title` cliloc, `publish`, the `quest` its button offers and whether that quest is `questReady`, its `url`), the `greetings` (the shard's own, `custom`, with `id`, `title`, `body`, `link`, `linkText`, `author`, `created` and `expires`; then the game's by `key`, `cliloc` and `publish`) and the `greetingVersion`, the `em`, `city` and `guild` posts (each `id`, `title`, `body`, `author`, `created`, `expires`; a city's `city` and `cityName`; a guild's `guild`, `guildName`, `abbreviation`, `place` and `event`), the guilds `barred` from posting, how many `criers` stand by its spots, the shard's `timeZone`, its `limits` and the EM `eventsPage`), Britain Commons (`britainCommons`: whether of the `era` (Endless Journey with Trammel open), whether `placed`, its `map`, `region` and `bounds` (rectangles x, y, width, height), its `people` (each `key`, `kind`, `x`, `y`, `z`, `serial`, whether `standing`) and how many places of the decoration of before are gone, `decorationGone`), the Town Cryer's quests (`townCryerQuests`: the `era`, whether `placed`, their `people`, the paladin's `remains`, Bennet Yardley's `corpses` (each `serial` and whom it is `seenBy`) and who is under the mysterious `potions`), each null before Endless Journey, the account vaults (`accountVaults`: whether `on`, the `rent`, `days`, `most` a rent account holds, `graceHours`, `auctionHours`, `auctionStart` and `mostItems`; the nine `locations`, each with its `key`, `name`, `map`, whether `laidOut` by the server, the `managers` standing, its `vaults` and how many are `free`; every vault (`vaults`: `serial`, `location`, `index`, place and `facing`, the renting `account`, `rentedAt`, `rentDue`, the rent account's `balance`, `pastDue` (when its contents go to auction) and whether `awaiting` a free auction vault, and the `items` and `stones` it holds); the gazebo's `auctionVaults` (`serial`, `index`, place, whether `free`, and its `auction` as auctionSafes has it); the prizes put by for their winners (`storage`: `chest`, `winner`, `until`, `items`); and the accounts' vault `tokens`), Endless Journey's free accounts (`endlessAccounts`, in every era: whether the world `heeded` their limits (from Endless Journey on), what `newAccounts` are (`full` or `endless`), the `lapseDays` before an idle full account becomes one (0 never), the limits' `characters`, `bankItems` and `ghostMinutes`, and the `endless` accounts by name), the holiday gifts (`holidayGifts`: the `minimumDays` a character must be and each year's, 2014 to 2019, with its `setting`, `season`, whether `running`, how many `given` and `redeemed` and its token's `choices`), the anniversary gifts (`anniversaryGifts`: the `minimumDays` a character must be, whom the cards are from (`cardFrom`), and each of the 9th, 12th to 17th, 18th, 19th, 20th and 21st to 24th (`gifts`: `year`, `name`, `publish`, the era it is `since`, its `setting`, whether `running`, its `season` and how many have been `given`)), each null before; the seasonal events (`seasonalEvents`, as GET /api/seasonal-events); the veterans' rewards program (`veteranRewards`: whether `enabled`, the `intervalDays` of a stretch, the `startingLevel`, whether the half-year `statReward` and the veterans' `titles` are given in this era, the `years` the era has rewards for, and every reward of every era (`rewards`: its `id`, `year`, `category`, `cliloc`, the `kind` made, the era it came with (`since`) and its `publish`, whether this era has it (`ofEra`), and a cloak's `hue` or the auction safe's `count`)); from Mondain's Legacy the veterans' character statues (`veteranRewardItems`: its `statues`, each with its `id`, `name`, stone `type` (jade, marble or bronze), `house`, `map`, `x`, `y`, `z`, `pose`, who it was `sculptedBy` and when (`sculptedOn`) and whether it is `standing`; null where the script is not running); from High Seas the mannequins standing in houses (`mannequins`: each one's `serial`, `owner` and `ownerName`, `house`, `body`, `description` (from Endless Journey; '' for none), what it `wears` (`serial`, `layer`, `name`), `map`, `x`, `y`, `z`; null before) and whether Salis the Ophidian Cook's spawners stand (`dishBestServedCold`: `placed`; null before); the veterans' house add-ons (`rewardAddons`: each placed one's `serial`, `deed`, `behaviour`, place, `house`, its store `held` of its `most`, the `charges` of a cannon or station and whether a station is `on`, the `maps` in Davies' Locker, a lighthouse's `account`, when a gadgetry table may next build (`nextGolem`), and how many `braziers` burn; null before Mondain's Legacy), and the auction safes (`auctionSafes`: each safe's `serial`, place, `house` and who may bid, `level`, and its `auction`: the `item` on show, `description`, `startBid`, `buyout`, `minutes`, the `seller`, `startedAt` and `endsAt`, the winning bid's bidder and `most` (`highest`), the `current` bid, the `history` of bids, and once ended the `winner` with the `price`, the `change` owed and `until` when it may be claimed; null before), the contest castles and keeps (`contestHouses`: whether `open`, and each of the thirty-three `designs` with its `multi`, `name`, `kind` (keep or castle), `cost`, `publish`, whether the client files have it (`known`) and how many are `standing`), the fallen houses' barrels (`houseCollapse`: whether `open`, and each fenced `site` with its `id`, the house's `name` and `owner`, place, when it `fellAt` and its fence comes down (`fencedUntil`, null once down), the `barrels` standing and how many things were `packed` and `deleted`), each null before Endless Journey, the aquariums (`aquariums`: whether of the `era` and of the `elegant` ones, each tank (`tanks`: its `serial`, `deed`, place, `food` and `water` (each `state`, `maintain`, `improve` and `added`), `live`, `dead` and the `most` it may keep, what it `held`, `vacation` days, `events` waiting, whether a `reward` waits and its `next` reckoning) and the elegant aquariums' `recipes` with their `price`; null before Mondain's Legacy), and from Stygian Abyss the Primeval Lich's lever puzzle (`lichPuzzle`: whether it is `standing`, while its spawn runs, and who `solvedBy` this run), its instanced lairs (`saPeerless`: Medusa's and the Stygian Dragon's, each with whether it is `raised`, its `summoner` and `keysLaid`, the parties `queued`, and its three `copies`, each with its `state` (available, reserved, fighting or looting), its `party` and `fighters`, its master's `boss` health and the `minutesLeft`) and its bosses' artifacts (`saBosses`: each boss's `own` and `shared` lists, and how many of each have been `given`).",
    params: {
      ...map,
      systems:
        "optional: 0 for the map only: the spawners, item spawners, ships, houses, corpses, towns and creatures, and the figures said beside the map's tools (worldSpawns, champions, championTypes, championScrollSkills, lichPuzzle, decoration, npcShips, news, camps, treasureChests, playerVendors), without the rest of the systems' reports",
      spawners:
        'optional: 0 to leave out `spawners`, much the largest part of the answer, for a caller that does not show them',
      spawnersSince:
        'optional: the `spawnersVersion` of the spawners the caller has; `spawners` is left out while they are unchanged since, and sent when any has been placed, changed or taken away (or the server has restarted)',
      kept: 'optional: 1 when an answer up to five seconds old will do (its count of the decoration, up to a minute), for a caller that asks over and over (a live map); it is then gathered once in five seconds at most',
    },
  },
  '/api/guilds': {
    area: 'world',
    summary:
      'Every guild, by the guilds script of the world\'s era (`system` "old" before Samurai Empire, "new" from it): name, abbreviation, charter, website, type, leader, and members (with their rank from Samurai Empire on, 0 Ronin to 4 Guild Leader, title, whether online, when last on and whom they vote for); before it the guildstone, candidates and wars, and from it the alliance and each war with its kills, the kills that win it and when it ends, and the war proposals; and every alliance with its leader, members and the guilds asked in.',
  },
  '/api/spawners': {
    area: 'world',
    summary:
      "The spawners a filter takes, by id, a page at a time: `total`, and `spawners`, each its `id`, `kind` (the first of what it makes, summing it up), `count` (the most out at once over all it makes), `map`, `x`, `y`, `z`, `range`, `respawnSeconds`, its `spec` (an empty record for a spawner of one kind: its `uid`, `name`, `notes`, `tags`, `source`, `off`, `entries`, `group`, delays, `mode`, `stages`, areas, hours, season, trigger, `duration`, `sleep` and `onSpawn`) and its `status` (`state`: off, held, out of hours, out of season, asleep, waiting to be set off, cooling down, full, filling, waiting, unplaceable or nothing to make; `alive`, `creatures`, `items`, `kills`, `left`, a stage's `stage` and `stageKills`, `nextIn`, `coolsIn`, `endsIn` in seconds, and a `problem`). Read a single spawner and its spec with `GET /v1/spawner?id=<id>`. Words are matched without regard to case.",
    params: {
      map: 'optional: only those on this map',
      x: 'optional, with y: only those within `range` tiles of here',
      y: 'optional, with x',
      range: 'optional, with x and y: how far, 50 if not said',
      source: 'optional: where they came from (staff, world, or a system)',
      tag: 'optional: only those with this tag',
      state: "optional: only those in this state (their status's)",
      kind: 'optional: only those that make this kind (an entry, their group, or their kind)',
      text: 'optional: words in their name, notes, tags, file name, group or kinds',
      ids: 'optional: only these, by id, separated by commas',
      offset: 'optional: how many to skip, 0 if not said',
      limit: 'optional: how many to give, 1 to 500, 100 if not said',
    },
  },
  '/api/spawner': {
    area: 'world',
    summary:
      'One spawner by its id, as GET /api/spawners lists them (with `spec` and `status`). 404 if there is none.',
    params: { id: 'the spawner id' },
  },
  '/api/spawners/near': {
    area: 'world',
    summary:
      'The spawners at a spot (up to 100): those whose area (their rectangles, or the square of their range) covers it, or whose area or own spot is within `within` tiles of it. Those covering it come first, then the nearer area, then the nearer spawner, so the first is the one a click there means. Each as GET /api/spawners lists them, with `area` (tiles to the nearest edge of where it places, 0 inside), `distance` (tiles to the spawner) and `covers`.',
    params: {
      map: 'optional: the map, 0 if not said',
      x: 'the spot',
      y: 'the spot',
      within: 'optional: 0 to 64 tiles, 8 if not said',
    },
  },
  '/api/spawners/tags': {
    area: 'world',
    summary:
      'The tags spawners have, the named sets staff find and change together: `tags`, each its `tag` and how many spawners have it (`count`), the most used first. Tags are matched without regard to case; GET /api/spawners takes one as `tag`.',
  },
  '/api/spawn-groups': {
    area: 'world',
    summary:
      "The spawn groups, by name: named, weighted lists of what to make that any number of spawners use by `spec.group`, each its `name`, `notes`, `entries` (as a spec's) and how many spawners use it (`usedBy`).",
  },
  '/api/designs': {
    area: 'items',
    summary:
      'The designs captured from the world, to stamp down again: the most pieces a design may have (`most`) and the widest a capture may be (`mostSide`), and each design by `name` with how many `pieces`, its footprint `width` and `height` in tiles, its `depth` in heights, how many pieces are scenery (`statics`), who saved it (`by`) and when (`at`).',
  },
  '/api/design': {
    area: 'items',
    summary:
      "One design and its `pieces`, as a list's are said, each one's `dx`, `dy`, `dz` from the origin, `itemId`, `hue`, `name` if it has one and whether it is scenery (`fixed`), in the order the client draws them, back to front. 404 for a design there is not.",
    params: { name: 'the design' },
  },
  '/api/stamps': {
    area: 'items',
    summary:
      'The last 100 stamps, newest first, each its `id`, `design`, where (`map`, `x`, `y`, `z`), who stamped it (`by`) and when (`at`), how many `pieces` it laid and how many are still `standing` there.',
  },
  '/api/commands': {
    area: 'world',
    summary:
      "The `[` commands the one asking may use in the game, by their rank (a key, an admin's): each its `name`, how it is typed (`usage`), its `help` and the rank it needs (`level`: player, gm or admin).",
  },
  '/api/props': {
    area: 'world',
    summary:
      "Everything someone or something is, as staff's [props shows it, worked out from what the scripts can read of it: its `name`, what it `is` (player, creature or thing), a `summary` line, the `graphic` and `hue` it looks like, and its properties in `groups` (Overview, Stats, Combat, Skills, Status, Place, Relations, Kind, Item, Data and More, each a `key`, `title` and its `lines`), each line its `name` (as /props/set takes it: `hits`, `skill.Magery`, `data.paragon`, `data.book.pages.0`), a `label`, its `value` in words, its `type` (number, text, yes-no, link, list, object or none), what to type if it may be set (`set`) and what a box to set it starts with (`typed`), whether it is a list or record a script keeps that opens (`opens`: list or record) and an entry that may be taken out of one (`removable`), and who or what it leads to (`links`: `serial` and `name`); with `inside`, that list or record opened (`inside`: its `name`, a `title` as a path, its `kind` and its entries as `lines`); and whether you may change it (`mayChange`: not one of your own rank or higher, nor what such a one carries).",
    params: {
      serial: 'a mobile or item serial',
      inside: 'optional: a list or record a script keeps to open, by its name (data.book.pages)',
    },
  },
  '/api/item': {
    area: 'items',
    summary:
      'One item: what it is, where it is, what is directly inside it, and as `notes` what the game keeps on it (a lock, a trap, its condition, who made it, how much use a tool has left, its magic); from Age of Shadows on, its magic in words (`magic`) and as numbers (`properties`, `skillBonuses`); from Stygian Abyss on, for arms, armour, a ring or a bracelet, what it is to Imbuing (`imbuing`: its `sort`, why it may not be imbued as `notImbuable`, `timesImbued` and `imbued`, its `properties` of `maxProperties`, its `weight` of `maxWeight` and its `trueWeight`, and what it unravels into, `unravelsInto`, with the Imbuing that takes); from High Seas, what the random item generator or a reforging made of it (`loot`: its `power` by number and `powerName`, its `prefix` and `suffix` names, its `drawbacks`, `noRepair`, and its `weight` of `mostWeight`), and the refinement of a piece of armour (`refined`: what it adds to the most of each resistance; that of Defense Chance Increase moves the other way).',
    params: { serial: 'the item serial' },
  },
  '/api/items/near': {
    area: 'items',
    summary: 'Items lying on the ground around a spot (up to 500).',
    params: { ...spot, range: '0 to 30 tiles' },
  },
  '/api/world/area': {
    area: 'world',
    summary:
      'What the live map shows of one patch of a map: every player on the map (`players`: `serial`, `name`, `account`, `x`, `y`, `z`, `dead`, `staff`); the creatures in the patch (`creatures`: `serial`, `name`, `kind`, `x`, `y`, `z`, and `tame` for a pet or one summoned), up to 2,000, with how many there are (`total`); and, asked from the panel, your own character in the game (`you`: `serial`, `name`, `map`, `x`, `y`, `z`, or null). Without a patch, only the players and you. The patch is 1,024 tiles a side at most.',
    params: {
      ...map,
      x0: "optional: the patch's left edge, a tile X",
      y0: 'optional: its top edge, a tile Y',
      x1: 'optional: its right edge',
      y1: 'optional: its bottom edge',
    },
  },
  '/api/world/items': {
    area: 'world',
    summary:
      'The items lying in the world in one patch of a map, up to 2,000 (loose things before fixed scenery), with how many there are (`total`): each with its `serial`, `itemId`, `name`, `hue`, `amount`, `x`, `y`, `z`, whether `fixed` and a `container`, and for a door or sign of a house the name of the house (`house`). The patch is 256 tiles a side at most.',
    params: {
      ...map,
      x0: "the patch's left edge, a tile X",
      y0: 'its top edge, a tile Y',
      x1: 'its right edge',
      y1: 'its bottom edge',
    },
  },
  '/api/items/search': {
    area: 'items',
    summary: 'Find item graphics by what the client calls them, best matches first (first 200).',
    params: { q: 'part of a name, at least two letters' },
  },
  '/api/item-properties': {
    area: 'items',
    summary:
      "Every item property of the world's era, from Age of Shadows on (Hit Chance Increase, Faster Casting...; Mondain's Legacy's Balanced and Velocity from it, Stygian Abyss's eaters, resonances, Casting Focus, Soul Charge, Reactive Paralyze, Hit Mana Drain, Hit Fatigue, Hit Curse, Splintering Weapon, Blood Drinker and Battle Lust from it, each with its era as `since`): its key, name, what it does, the least and most one item may have, and whether it is only on or off; and the skills, how many one item may raise and by how much; the resistances it may add to; the slayers; and the kinds of harm a weapon may deal besides physical. 409 before Age of Shadows.",
  },
  '/api/seasonal-events': {
    area: 'world',
    summary:
      "The seasonal events listed together: the Treasures of Tokuno (Samurai Empire), the holiday gifts (2014, Publish 88, on or off, keyed `holiday-gifts`; 2015 to 2017 of Time of Legends and 2018 and 2019 of Endless Journey, each listed from its era, keyed `holiday-gifts:2015` and so on), the Treasures of Doom (Publish 87), the Treasures of Kotl City (Publish 94), the Treasures of the Sorcerer's Dungeon (Publish 98) Rising Tide (Endless Journey, Publish 104; on or off, no season) and the anniversary gifts, each of its era (the 9th, Publish 43; the 12th, Publish 61; the 13th to 17th, Publishes 68.3, 72, 78, 83 and 86; the 18th, 19th and 20th, Publishes 90, 94 and 98.1; keyed `anniversary-gifts:18` and so on). Each with its `key`, `name`, the era it came with (`since`, and `ofEra` whether the world has it) and `publish`, how it is set (`mode`: off, on, or in season), whether it is `running`, its `season` (`from`, a month and day, and its `days`; null for one with none) and its `next` start and end (ISO times), the `setting` that turns it (its `script` and `name`, changed as any script's setting is) and what it does (`about`). GET /api/world has the same under seasonalEvents. 409 when the seasonal-events script is switched off.",
  },
  '/api/imbuing': {
    area: 'items',
    summary:
      "From Stygian Abyss on: Imbuing's table. Every property it may give (`id` the game's number; `key` as /api/item-properties names it, or `resist:`, `slayer:` or `skill:` and a name; `weight` in hundredths, `start`, `max` and `step`, a sort's own most as `maxOn`; its `primary`, `gem` and `special` ingredients; `offered`, the menu's category for each sort it may go on: melee, ranged, armour, shield, jewel; the `group` one replaces another of; `twoHanded` for a bow's own); the most properties and weight a thing holds (`maxProperties`, `maxWeight`); the chance's numbers, a gargoyle's apart (`chance`); what a thing unravels into by its weight (`unravel`); and what creatures carry for it (`drops`). 409 before Stygian Abyss.",
  },
  '/api/loot': {
    area: 'items',
    summary:
      "From High Seas: the random item generator's tables (Publishes 73 and 86). Its `budget` numbers (a creature's fame divisor, least and most, Felucca's budget and luck, the powerful budget of 550, the most properties), the bosses' bonuses by kind (`bosses`), the item powers by number (`powers`, with each one's tooltip line: Minor Magic Item 1 to Legendary Artifact 8, a reforged thing's 9 to 13), the twelve names (`names`: `id`, `name`, their `prefix`, `suffix` and `menu` words, and each collection's package of properties with its reforging table or fixed value), every property loot of a sort may have (`properties`: melee, ranged, armour, hat, shield, jewel; each `key`, `step`, `max` and the steps `over` it a powerful budget may reach), and the `drawbacks`. 409 before High Seas.",
  },
  '/api/vendor-search': {
    area: 'world',
    summary:
      "From High Seas (Publish 85.4, 20 March 2014): the player vendors' goods, searched as a player's Search Vendors window does. Each result has its `vendor` (`serial`, `name`, `shop`, its `house` or null, and where it stands), its `item` (`serial`, `itemId`, `hue`, `amount`, `name`), its `price`, whether it is `inContainer` (inside a container sold whole), its `facet` and whether it is an `auction` (from Endless Journey, Publish 107: with `auction=true` the auctions running at houses' auction safes that were set up since are searched in place of the vendors, each at its Buy Now price or else its current bid, its `vendor` then the safe, named for its house); free goods are not listed. `criteria` lists every criterion the window has (`key`, `category`, its cliloc `label`, and whether it `takesValue`). 409 before High Seas.",
    params: {
      name: 'optional: words every one of which is in the name, in any order',
      min: 'optional: the least price, in gold',
      max: 'optional: the most price, in gold',
      sort: 'optional: low (cheapest first) or high',
      auction:
        'optional, from Endless Journey: true to search the auction safes in place of the vendors',
      criteria:
        'optional: up to twenty criteria by key, comma separated, each with :value for one that takes a value (at least that much): `hitlightning:30,slayer-undead`',
    },
  },
  '/api/places': {
    area: 'world',
    summary:
      'Places worth going to on a map (Felucca if not said): the starting cities offered on it, each town with a spot in it where someone can stand, and the named places staff go to with [go (kind `place`: dungeon levels, shops, shrines, moongates, landmarks, islands), each with the groups it is listed under (`path`) and its height (`z`) where known.',
    params: { ...map },
  },
  '/api/character/items': {
    area: 'items',
    summary:
      'Everything a character owns: worn, in the pack and in the bank, containers opened out.',
    params: { serial: 'the character serial' },
  },
  '/api/creatures': {
    area: 'content',
    summary:
      'Search the creatures that can be spawned, with how each fights and whether it keeps a shop (first 100 matches).',
    params: { q: 'optional: part of a name' },
  },
  '/api/scripts': {
    area: 'content',
    summary:
      "Every script with how to name it (`script` for its settings, `ref` for switching it), the settings it offers and what each is now, and under `off` the scripts that are switched off. Everything the scripts describe, the game's own (files under game/) and the shard's: kinds of creature and item, spells, skills, and systems with the commands, regions, rules, timers and records each has set up. Where each comes from, what it does, and any script that failed, with why. Each script says the eras it is for (`since`, `until`) and whether it is `mixed` in from another era; `outOfEra` lists those written for other eras than the world's, which are not in use unless switched on (mixed in) with /scripts/switch.",
  },
  '/api/scripts/packages': {
    area: 'content',
    summary:
      "Script packages from uojs.dev's Resources on this shard: the `site`, whether a host runs the shard and connects it itself (`byHost`), the shard's `era` (packages say which eras they are for), whether packages may be installed here (`available`, and `why` not: a shard needs a scripts folder of its own), the account it is `connected` as (`username`, the `shardName` the site knows it by, `since`) or null, a code waiting to be approved (`pending`: `code`, `url`, `urlComplete`, `expiresAt`) or null, what became of the last code, or of the connection (`outcome`: connected, denied, expired, or revoked where the site no longer knows the shard) and each package listed in `packages.json` (`resource`, `version`, `versionString`, `title`, `folder`, `digest`, `acceptFlags`) with how it stands in the scripts folder (`state`: installed, outdated, missing, or `owners` for a folder of that name without a package's note), the `installedVersion` and `installedAt`; `old` names packages a host installed before shards fetched their own (`folder`, `resource`, `title`), which the next sync moves onto the list; `listProblem` says what is wrong with a list that cannot be read. The key is never shown.",
  },
  '/api/scripts/packages/resource': {
    area: 'content',
    summary:
      "A script resource on the site, as the member the shard is connected as sees it: the `resource` (`id`, `title`, `tag_line`, `author`, `category`, `url`, `current_version_id`, `current_version`, `updated`, `downloads`, `rating`, `ratings`, the `eras` its author says it is for, none meaning any, and its `description` in plain words), its last `updates` (`title`, `date`, `text`) and its `versions`, newest first, each its `id`, `version_string`, `release_date`, whether `current`, what the site's checks found (`check`: pass, warn, fail, unchecked or pending, the UOJS version it was `checked_with`, the `flags` raised, each its `code`, `file`, `line` and `text` in words, and an AI `review` with its `verdict`, `summary` and `concerns`, each its `file`, `line`, `severity` and `text`, or null), whether it is `installable`, whether flags must be accepted first (`must_accept`) and why not (`why_not`). 403 where the member may not view resources on the site at all, or may see this one but not download it; 404 for one the member cannot see; 409 where the site revoked the shard's key (it is then disconnected); 409 for one that is not a script package.",
    params: { id: "the resource's number, or the address of its page" },
  },
  '/api/scripts/packages/browse': {
    area: 'content',
    summary:
      "The script packages on the site the member the shard is connected as may see, as its Resources page lists them, a page of 20 at a time: `items`, each as `/scripts/packages/resource` gives a `resource` without its description, with `current_check` (pass, warn, fail or pending); the `categories` of script packages (`id`, `title`); the `eras` (`key`, `name`); `page`, `pages` and `total`. 403 where the member may not view resources; 409 where the site revoked the shard's key.",
    params: {
      q: 'words in the title or tag line (optional)',
      category: "a category's id (optional)",
      era: "an era's key: packages that say they are for others are left out; those that say none count as any era (optional)",
      order: 'updated (the default), new, downloads, rating or title (optional)',
      page: 'from 1 (optional)',
    },
  },
  '/api/scripts/packages/updates': {
    area: 'content',
    summary:
      'Each package listed, with the newest version on the site: `packages`, each its `resource`, `folder`, the `version` and `versionString` pinned, the `eras` it says it is for, the `latest` version as `/scripts/packages/resource` gives a version (or null), whether it is `newer` than the one pinned, whether Update would install it (`canUpdate`: newer, installable, and no flags to read) and an `error` where the site will not give it.',
  },
  '/api/scripts/apis': {
    area: 'content',
    summary:
      "What the scripts' systems offer of their own (a system's `api`, for one kept and shipped on its own): in `systems`, each by its `system` name with its `reads` (each `name`, `summary`, whether shown on a `character`'s page, and `params`), its `actions` (each `name`, `summary`, `label`, the `confirm` asked first or null, whether offered on a `character`'s page or for a `person` clicked in the game, `access`: gm or admin, and `params`), its `events` by type, its `character` (how it stands on a character's page: `title`, `group` and whether it has a `page` of its own) or null, and the `file` of the script that offered it. A parameter is `name`, `label`, `help`, `type` (number, text, boolean, choice or serial), its `min`, `max`, `step`, `maxLength` or `options`, and whether `optional`. Gone when the system is switched off.",
  },
  '/api/scripts/standing': {
    area: 'content',
    summary:
      "Where a character stands with each system whose `api` says how it stands on a character's page: in `systems`, each `system` with its `title`, its `group` (Character, Skills and arts, Quests, Points and rewards, Factions and cities, Crafting and trade, Items or Game modes), whether it opens on a `page` of its own, and its `summary`: one line, or null for a character with nothing in it. `failed` where the script went wrong saying it.",
    params: {
      serial: "the character's serial",
    },
  },
  '/api/scripts/view': {
    area: 'content',
    summary:
      "A system's page of a character, as its `api` lays it out (`character.view`): `view`, or null where it lays out none, with its `stats` (each `label`, `value` and `note`) and its `sections` (each `title`, its `text`, `facts` as `label` and `value`, a `table` of `columns` and `rows`, and the `actions` of its own offered there, by name). Only words and numbers, the lists kept to sensible lengths. 404 for no such system on a character's page; 500 where its script went wrong.",
    params: {
      system: 'the system, by name',
      serial: "the character's serial",
    },
  },
  '/api/scripts/read': {
    area: 'content',
    summary:
      "One of a system's own reads, as /scripts/apis lists them: `system` and `read`, and its parameters beside them. What it gives is the script's. 400 for a parameter missing or not of its kind; 404 for no such system or read; 500 where the script went wrong (its error is listed with the scripts').",
    params: {
      system: 'the system, by name',
      read: 'the read, by name',
    },
  },
  '/api/scripts/settings': {
    area: 'content',
    summary:
      "One script's settings, each with what it offers, what it is now and whether it has been changed. Every creature has its numbers as settings (hit points, damage, strength, dexterity, intelligence, armour, skills, how often it strikes and steps, how far it sees, when it runs, what poison it shrugs off, gold, and what taming it takes); /scripts lists creatures with only how many settings each has and how many are changed, and this is where they are had.",
    params: { script: 'the script, as /scripts names it: "creature:dragon", "system:pets"' },
  },
  '/api/creatures/names': {
    area: 'content',
    summary: 'The name of every creature that can be spawned.',
  },
  '/api/art': {
    area: 'content',
    summary:
      "What the shard's client folder has of the art the panel draws windows with, as the client draws them: where its pictures for windows (`gumps`) and item art (`items`) are read from (`uop`, `mul`, or null), how many `hues`, the unicode `fonts` by number, and whether it has Cliloc.enu (`cliloc`) and tiledata.mul (`tiledata`). The art itself is the panel's own, gzipped binary read by its window renderer (`/gump-render.js`): `/api/art/gumps?ids=` and `/api/art/items?ids=` (up to 100: each a 32-bit number, 16-bit width, height and flags, 1 for hued only where grey, then 16-bit pixels, 0 clear; one the client lacks has no size), `/api/art/hues` (a 32-bit count, each hue's 32 colours, then each one's name in 20 bytes), `/api/art/font?font=&block=` (256 letters of a unicode font from block × 256: each one's offsets across and down, width and height, then the bitmaps of those with a size), `/api/art/clilocs?ids=` (the client's words, JSON), `/api/art/animations?ids=` (how item art is animated, from animdata.mul: each animated one's `frames`, the graphics shown in turn, and `interval`; JSON) and `/api/art/index` (which pictures for windows, `gumps`, and item art, `items`, the folder has, as runs of `[first, last]`, and each item art's name from tiledata.mul in the order of its numbers, `names`; JSON).",
    panelOnly: true,
  },
  '/api/windows': {
    area: 'content',
    summary:
      "The windows the scripts declare previews of, for the panel's Windows page: whether any script has made them known (`available`), the catalogue's `version` (it goes up whenever a script declares previews again, or a theme is made known), each window (`window`, `description`, the script it is declared in, `file`) with its `previews` (`name`, the `theme` it is shown in, `description`, and the previews its buttons lead to, `leads`, where the script names them), every theme as plain data (`themes`: its frame, surfaces, tones with their hue, RGB and 15-bit colour, buttons, ticks and spacing), and what was last pressed in a preview shown to you in the game (`answer`: the window and preview, when, whether it was closed, the button's number, name and what it stands for (`button`, `value`, `stands`), the preview it led to (`leads`: `window`, `preview`, and `missing` where none is declared; the one led to is shown next), what was typed and what ticked; never acted on), or null.",
    panelOnly: true,
  },
  '/api/windows/preview': {
    area: 'content',
    summary:
      "One preview drawn as the client is sent it, for the panel to draw with `/gump-render.js` and inspect: the `layout` and `lines` (every page is in them; the panel picks the page drawn), the window's `width`, `height` and `kind`, where it opens (`at`) and whether a right-click closes it (`closable`), the `theme` it was laid out in, how many `pages` it turns, its buttons (`buttons`: `id`, the name the server is given it by, `value`, what it stands for in the script, as JSON, `stands`, and the preview it leads to, `leads`: `window`, `preview`, `missing` where none is declared), the names of its boxes to type in (`entries`) and of its ticks and round buttons (`checks`) in the client's numbering, the script it is declared in (`file`), the catalogue's `version`, and the boxes it was laid out as (`boxes`: kind, name, place, size and depth; none for a window placed by hand). 404 for a window or preview there is not, 400 for a theme there is not, 422 where the preview throws or is too big for any client.",
    params: {
      window: 'the window, as /windows names it',
      preview: 'the preview, by name',
      theme:
        "optional: a theme to draw it in (a window naming its own keeps it); the preview's own, or the shard's, if not said",
    },
    panelOnly: true,
  },
  '/api/effects': {
    area: 'content',
    summary:
      "The effects the scripts name, to play by name (`[fx` in the game, `/effects/play` here): whether any script has named them (`available`), the catalogue's `version` (it goes up whenever a script names one again), and each effect: its `name`, a `description`, its `group` (explosions, waves, special, missiles, or a shard's own), whether it is aimed (`aims`: `facing`, a way, as a wave is; `target`, at someone or something, as a missile is; or null), the `numbers` it is made from (each `key`, `label`, `least`, `most` and `default`: range, speed, times again, inward), the script it is declared in (`file`), and for one made on the panel its `definition`. Also the effects made on the panel as kept (`made`: `name`, `description`, `group`, `numbers`, `definition`, who saved it, `by`, and when, `at`), those placed in the world (`placed`: `id`, `effect`, its `numbers`, `map`, `x`, `y`, `z`, `facing`, how often it plays, `every`, in seconds, `by` and `at`), and how many effects players have been sent and how many were left out of their share since the server started (`counts`: `sent`, `dropped`, and the share a second, `perSecond`).",
  },
  '/api/effects/plan': {
    area: 'content',
    summary:
      'One effect worked out, without playing it: every effect the client would be sent (`shots`: when, `t`, in seconds from the start; `kind`, at a spot, moving or lightning; where, `at`, as `dx`, `dy`, `dz` from where it is played, and for a moving one where it goes, `to`, or `target`, and when it `lands`; its `graphic`, `hue`, `blend`, `speed` and `duration`), each tile reached and when (`touches`: what a script harms there), where missiles land (`landings`), the `sounds`, how long it lasts (`lasts`, seconds), how many were left out to keep within the most (`trimmed`), and the `numbers` it was made from. The same `seed` gives the same plan; played in the game each is put on the ground where it lands. 404 for an effect there is not.',
    params: {
      effect: 'the effect, by name; or, for one not yet saved, `definition`',
      definition:
        'optional, in place of `effect`: an effect written as JSON, of the parts of the effects library (https://uojs.dev/docs/scripting/effects#written-as-json-on-the-panel), planned without being saved; 422 with what is wrong with it',
      numbers: 'optional, with `definition`: its numbers as JSON, `{"range": 3}`',
      range:
        'optional, and its other numbers by key (speed, repeat, reverse...): as /effects lists them',
      facing: 'optional: the way it faces, 0 north round by the east to 7',
      tx: 'optional: for a missile, how far across its target is',
      ty: 'optional: and how far down',
      seed: 'optional: its random numbers come from this',
    },
  },
  '/api/instances': {
    area: 'world',
    summary:
      'The instances: private copies of a place, one for each party that goes in (the instances system). Whether the system is there (`available`); each kind the scripts name (`kinds`: `name`, `title`, how many of its rooms are `free`, the `most` who may be in one, how long one `lasts` in seconds or null, how long one may be `away` before being put out, its `file`); and each open now (`open`: `id`, `kind`, `title`, its `room` number, `map`, `x`, `y`, `width`, `height`, how many `seconds` it has been open, its `timeLeft` or null, its `members`, each `serial`, `name` and whether `away`, and how many have been in it, `everyone`).',
  },
  '/api/schedule': {
    area: 'world',
    summary:
      "The scheduler and calendar (the schedule system). Whether the system is there (`available`); the shard's `timeZone` and the day its week begins (`weekStart`); the time `now`, and when the next day and week begin (`nextDay`, `nextWeek`), each a moment: `at` (seconds since 1970) and as the shard's clock `shown`s it; the numbers of `today` and this `week` (keys for daily and weekly resets); each job done by the clock (`jobs`: `name`, `title`, its `rule`, what it `says` in words, its `catchUp` (once, each or skip), when it was `last` done and is `next`, whether `enabled`, whether it is staff's own `announcement`, and its `file`); each season (`seasons`: `name`, `title`, its `span`, staff's `mode` (season, on or off), whether `on`, and this one's or the next one's `from` and `to`, or null); and staff's announcements (`announcements`: `id`, the `words`, its `rule`, the minutes before to `warn`, its `hue`, who made it, `by`, and when, `made`).",
  },
  '/api/encounters': {
    area: 'world',
    summary:
      'The encounters: bosses fought in phases (the encounters system). Whether the system is there (`available`); each encounter named (`encounters`: `name`, its `phases`, each `name` and `until`: `health`, `seconds`, or `scripted`, or null for the last; its `abilities`, each `name`, `every` (seconds, or a least and a most), the `phases` it is used in or null for all, its `range`; its `range`, `leash`, `enrage` (`after`, `harm`) or null; whether it was `made` on the panel, and its `file`); and each boss given one (`fights`: `serial`, `name`, `encounter`, `map`, `x`, `y`, `phase`, `phaseNumber`, `phases`, its `health` from 0 to 1, `seconds` into the fight or null before it begins, whether `enraged`, how many `foes` and `adds`, and the `credit`: who has done how much harm, `serial`, `name`, `damage` and `share`, the most first).',
  },
  '/api/definitions': {
    area: 'content',
    summary:
      'Definitions made on the panel: things written as JSON by staff instead of a script, checked, kept with the shard and made live at once (the definitions system). Whether the system is there (`available`); each kind (`kinds`: `kind`, as `effect` or `encounter`, its `title`, a `description`, `examples` to start from by name, each with its `numbers` and `definition`, and where its language is told, `guide`); and every one saved (`saved`: `kind`, `name`, `description`, `group`, its `numbers`, each `label`, `least`, `most` and `default`, the `definition`, who saved it last, `by`, and when, `at`).',
  },
  '/api/definitions/check': {
    area: 'content',
    summary:
      "Checks a definition without saving it: planned (or built) at each of its numbers' least, default and most. Whether it is right (`ok`), what is wrong and where if not (`problem`: `.abilities[1].telegraph.shape: is to name a shape`), and what it comes to (`summary`: lines, as its phases and abilities, or how many effects over how long).",
    params: {
      kind: "its kind: effect, encounter, or one of a script's own",
      name: 'optional: its name',
      definition: 'the definition, as JSON',
      numbers: 'optional: its numbers as JSON, each `{ "label", "least", "most", "default" }`',
    },
  },
  '/api/currencies': {
    area: 'characters',
    summary:
      'The currencies, unlocks and shops game modes keep (the currencies system). Whether the system is there (`available`); each currency (`currencies`: `name`, `title`, its `scope` (account, character or account-else-character), the `most` one may hold or null, its `step`, how many changes each keeps in its `history`, its `graphic`, `hue` and `file`, how many `holders` have any, their `total`, and the `top` twenty, each `name`, `account` or `serial`, and `value`); each set of unlocks (`unlocks`: `name`, `title`, `scope`, `file`, and its `entries`, each `key`, `name`, `group`, what it `needs` in words, the keys it `requires`, and its `price` (`currency`, `amount`) or null); and each shop (`shops`: `name`, `title`, its `currency`, whether it asks before buying (`confirm`: true, false or a price), whether it `refunds`, its `file`, and its `wares`, each `key`, `name`, `group`, `price`, what it `gives` (item, unlock, rank or run), the `most` ranks of a rank, whether bought `once`, the unlocks it `requires` as "set:key", and a line that `describe`s it).',
  },
  '/api/currencies/of': {
    area: 'characters',
    summary:
      "What a character or an account holds (`account`: the character's account, or null): each currency's balance (`balances`: `currency`, `title`, `scope`, `most`, `step`, the `value`, `whose` it is (account or character) and the `owner`'s name; or the `error` saying why it has none, as an account's currency asked of a character with no account); each set's unlocks (`unlocks`: `set`, `title`, `scope`, `whose`, `owner`, and its `entries`, each `key`, `name`, `group`, whether `open` and `how` (all, granted or earned), whether what it requires is open (`ready`) and its `progress` as done and of, or null); and each rank bought of a shop (`ranks`: `shop`, `shopTitle`, `ware`, `name`, the `rank` had, what was `spent` on it, the `most`, and whether the shop `refunds`). Each balance, set and rank says the `file` of the script that made the currency, set or shop (or null), by which it is known as that system's.",
    params: {
      serial: 'a character, by serial',
      account: 'or an account, by name',
    },
  },
  '/api/currencies/history': {
    area: 'characters',
    summary:
      'The last changes to what a character or an account holds of a currency, the latest last (`changes`: each `at`, in seconds since 1970, the `change`, what it `was` and is `now`, `why`, and `by` which of staff). As many as the currency keeps (50 if it does not say). 404 for no such currency.',
    params: {
      currency: 'the currency, by name',
      serial: 'a character, by serial',
      account: 'or an account, by name',
    },
  },
  '/api/effects/playing': {
    area: 'world',
    summary:
      "What is playing now: each effect with something still to send, each aura, and each placed effect as it plays (`id`, `kind`: effect or aura, its `label`, where it is: `map`, `x`, `y`, the serial of whoever or whatever it is on, `on`, when it began by the game's clock, `began`, and how long it lasts, `lasts`, null for an aura with no end). Stop one with /effects/stop.",
  },
  '/api/windows/checks': {
    area: 'content',
    summary:
      "The layout checker's findings for a preview, or for every preview: what the client would draw wrongly (`errors`) and what may be meant but is worth a look (`warnings`). Each finding has its `rule` (overflow, cut-off, overlap, outside, under-frame, fade-order, radio-split, duplicate-id, turn-page, lead, packet, label, short-line, tones, contrast, colour-box, theme-tone, client, missing-art), its `severity`, a `message` and a `hint` to put it right, and where it is: the canvas `part` (and the `other` part, for two), the laid-out `box` and what it is (`node`), its place and size (`at`) and `page`. With the shard's client folder (`withArt`), contrast is measured against the pixels the client draws under the words, a theme's tones against the client's hues, and the client's words by number are measured. Also the window's packet sizes in bytes (`bytes`: `plain` 0xB0 and `compressed` 0xDD). With no `window`, every preview's (`checks`) and the totals. 404 for a window or preview there is not, 400 for a theme there is not, 422 where the preview throws.",
    params: {
      window:
        'optional: the window, as /windows names it; every preview of every window if not said',
      preview: 'the preview, by name (with window)',
      theme:
        "optional: a theme to check it in (a window naming its own keeps it); the preview's own, or the shard's, if not said",
      art: 'optional: 0 to check without the client folder (no pixels, hues or client words)',
    },
    panelOnly: true,
  },
  '/api/weapons': {
    area: 'content',
    summary:
      "The weapons the server knows, by graphic: skill, damage, speed, strength needed, for bows their range and what they shoot (`ranged`; for Stygian Abyss's thrown weapons `thrown` true, `ammo` 0 and `range` their best reach), and for one that is a weapon only from a later era (the smith's hammer and the sledge hammer, from Age of Shadows) that era as `since`, and from Age of Shadows on its primary and secondary special moves in the world's era as `moves` (null before; a gnarled staff's Paralyzing Blow before Mondain's Legacy, Force of Nature from it) (first 200 matches).",
    params: { q: 'optional: part of a name, or a graphic number' },
  },
  '/api/crafts': {
    area: 'content',
    summary:
      "What the trades make, by graphic: the trade and its skill, the group it is listed under, the skill at which it can first be tried and at which it never fails, and what it is made of, and from Mondain's Legacy on the number of the recipe scroll it must be learnt from first (`recipe`, null for none; Stygian Abyss's rotworm stew 500), the expansion it is made from (`since`, null for every era) and whether only one who has read the book of basket weaving makes it (`basketWeaving`, Stygian Abyss's baskets), whether it is made only within two paces of a fire (`needsHeat`) or, from Endless Journey, of water (`needsWater`), and for a tinker's container trap the sort it lays on a chest in place of a thing made (`trap`: dart, poison or explosion; null for a thing) (first 200 matches). Also each trade with its chance of success at the least skill and, from Stygian Abyss on, what it alters into a gargoyle's at a soul forge (`alters`: from, fromItemIds, to, itemId, since), and how many kinds of tile ore and wood are had from.",
    params: { q: 'optional: part of a name, or a graphic number' },
  },
  '/api/armour': {
    area: 'content',
    summary:
      'The armour and shields the server knows, by graphic: rating, where it is worn, and how much it hinders meditation (first 200 matches).',
    params: { q: 'optional: part of a name, or a graphic number' },
  },
  '/api/settings': {
    area: 'settings',
    summary:
      "Every setting, its value and whether a change applies now or after a restart. On a shard a host runs for a customer (`hosted` true) the settings its host decides are not among them: where it listens and its ports, the address players are sent to, its login service and that service's secret, and its folders.",
  },
  '/api/settings/export': {
    area: 'settings',
    summary:
      'This shard\'s setup as a file, to set up another shard like it (`kind` "uojs-shard-settings", `format` 1): when it was `made`, from which `shard`, the UOJS `commit` it runs and its `era`; its `settings` (those that make one shard like another: never where it listens, its ports, addresses, folders, login service, name or any secret); its access `levels` between Player and Owner with what each follows and sets, not who holds them; `scripts`, what staff have set up of them (their changed `settings` by script, and the scripts switched `off` and `mixed` in from another era); and `webhooks` (`url`, `types`), without their secrets, which a key is never given (it exports from the panel). A part the key may not read is left out: levels need accounts:read, scripts content:read. `leftOut` says what this export left out and why; `notCarried` what no export carries.',
  },
  '/api/backups': {
    area: 'backups',
    summary:
      "The backups on disk, newest first, and their schedule. A backup kept for a reason (before a move to another era, before a restore) says why under `kept` and is never pruned. `restoreAtStart` is the restore asked for (with its `moment`, for a minute of the change journal), and `restoredFrom` the backup this run started from. `restartFrom` says where the restart that a restore waits for is done: `panel` (this server can restart itself, `POST /api/server/restart`), `service` (the Login service page restarts it) or `outside` (wherever it was started). `journal` is the change journal, or null where it is off: the `hours` it keeps, its size on disk in `bytes`, and its `reach`, the first and last minutes the world can be started from (`from`, `to`, how many `moments`), or null with no backup to carry forward. `copies` is the copy of each backup in a second folder (Copy backups to): whether one is set (`on`), the `folder` (the shard's own, named for it), whether it may be set here (`settable`: not on a hosted shard, whose host decides it, and is not told the folder), the `last` copy (`file`, `at`, `ok`, and why not, `problem`) or null, and the copies there (`files`, newest first).",
  },
  '/api/log': { area: 'logs', summary: 'The most recent entries of the server log.' },
  '/api/audit': {
    area: 'logs',
    summary: 'What has been done through the panel and the API, newest first.',
  },
  '/api/events/recent': {
    area: 'events',
    summary: 'Events the server has kept (up to the last 1000).',
    params: {
      after: 'optional: only events after this id',
      types: 'optional: comma-separated types, such as player.*,mobile.death',
    },
  },
  '/api/webhooks': {
    area: 'events',
    summary:
      'The registered webhooks and how their last deliveries went. A key is shown each address as where it leads and no more ("https://example.com/..."); an admin signed in to the panel sees it whole.',
  },
  '/api/keys': { area: 'server', summary: 'The API keys.', panelOnly: true },
  '/api/pages': {
    area: 'players',
    summary:
      "The help menu's page queue, urgent pages first and then oldest first: each page's number (`id`), its sender and their account, its kind (question, stuck, bug, suggestion, account, other, verbal or physical harassment), the message, when and where it was sent and how long it has waited (`waitingSeconds`), whether its sender is in the game (`online`) and since when they have been away where pages are kept through a logout (`away`), who is handling it, the staff account it is assigned to (`assigned`: `account`, `by`, `at`), the urgent mark (`urgent`: `by`, `at`), staff notes (`notes`: `by`, `text`, `at`), when it was first handled or answered and by whom (`firstHandled`, `firstBy`), and what has been done about it (`responses`); for verbal harassment the sender's speech log of the twenty minutes before. Also the predefined responses staff answer with, whether pages are kept when their sender logs out (`keepAway`), and the accounts with a staff role a page may be assigned to (`staff`). 409 if no script offers the help menu.",
  },
  '/api/pages/history': {
    area: 'players',
    summary:
      'The pages that have left the help queue, newest first: the last 180 days, 5,000 at most. Each with its whole record (as GET /pages has a page, with `ended`, how it ended as `outcome`: handled, answered, deleted, cancelled by its sender or logout, who ended it as `endedBy`, who was handling it, `waitedSeconds` to first handling and `openSeconds` in the queue), and `total` matched. 409 if no script offers the help menu.',
    params: {
      q: 'optional: words in the message, an answer or a note',
      id: 'optional: one page, by its number (what became of a page that has left the queue)',
      player: "optional: part of the sender character's name",
      serial: 'optional: the sender character, by serial',
      account: "optional: the sender's account",
      staff:
        "optional: part of a staff member's name: who handled, answered, noted, ended or was assigned it",
      kind: 'optional: question, stuck, bug, suggestion, account, other, verbal or physical',
      outcome: 'optional: handled, answered, deleted, cancelled or logout',
      from: 'optional: ended on or after this day (2026-12-01) or ISO time',
      to: 'optional: ended on or before this day, or before this ISO time',
      offset: 'optional: how many to skip, 0 if not said',
      limit: 'optional: how many to give, 1 to 200, 50 if not said',
    },
  },
  '/api/pages/stats': {
    area: 'players',
    summary:
      "The help queue's figures over the last `days` days: pages sent by day (`perDay`) and by week from Monday (`perWeek`), how the pages that ended did (`outcomes`), the wait to first handling (handled or answered) and to closing (handled, answered or deleted) as `count`, `median` and `p90` in seconds, by kind (`byKind`) and by staff member (`byStaff`: `firstHandled`, `closed`, `answers`); and the queue now (`queue`: `waiting`, `urgent`, `unassigned`, `unhandled`, `away`, `oldestSeconds`). 409 if no script offers the help menu.",
    params: { days: 'optional: 1 to 180, 30 if not said' },
  },
  '/api/chat': {
    area: 'players',
    summary:
      "The chat window's channels, each with whether it is always there and who is in it; and those in the chat in no channel (`idle`).",
  },

  // ---- actions (POST) ----
  '/api/save': { area: 'server', summary: 'Write changes to the world database now.' },
  '/api/version/check': {
    area: 'server',
    summary:
      'Reads the newest versions of UOJS now, unless they were asked for within the last minute, and says how this shard stands (`updates`, as /version gives it).',
  },
  '/api/server/reach-check': {
    area: 'server',
    summary:
      "Has uojs.dev connect back to this machine's public address on the shard's port, as a player outside would. Only the port is sent. Says `result` (open, refused, timeout or unreachable; null where uojs.dev did not try), `reachable`, the `address` and `family` it tried, `ms`, and where it did not try, `error` (private_address, too_many, busy, unavailable, ...), `problem` and `retryAfter` in seconds; with `found`, what was found in words, `sentTo`, `localAddresses`, the `firewallRule` to run, the `steps` to take and any `warnings`. Not on a hosted shard.",
  },
  '/api/update/start': {
    area: 'server',
    needs: ['update'],
    summary:
      'Update now, on a shard of its own cloned with Git: checks it can (Git, a clone following UOJS-Server on GitHub, no file of UOJS changed by hand, which are listed in `changedFiles` and never thrown away, 500 MB free), fetches what is new, backs up the world, moves the files on with a fast-forward only, runs npm ci where package-lock.json changed, then restarts after a countdown of `inSeconds` (0 to 1800, 5 minutes if not given) that warns the players; the shard then stops, to be started again on the new version. Gives back the `run` begun; it goes on in the background (/update shows each step). The shard\'s Owner only; 409 where it is not offered or one is under way; events server.update-started and server.update-finished. A key needs the "protected" scope and the "update" scope, which only the shard\'s Owner gives and "*" never includes.',
  },
  '/api/update/cancel': {
    area: 'server',
    needs: ['update'],
    summary:
      "Calls the update under way off, while no file has changed yet (during its check and backup). The shard's Owner only, or a key with the `update` scope; 409 where there is none, or it is past that.",
  },
  '/api/props/set': {
    area: 'world',
    summary:
      'Sets one property of someone or something, by the name /props gives it, from what is typed: as [props sets it, checked as it is set (a number within its bounds, yes or no, a skill within its cap). `location` ("x, y" or "x, y, z"), `x`, `y`, `z` and `map` (by number or name) move a mobile, as teleporting does, or an item lying in the world; an item carried or in a container is refused (400). Refused (403) for one of your own rank or higher, or what such a one carries.',
    params: {
      serial: 'a mobile or item serial',
      name: 'the property, as /props names it',
      value: 'what to set it to, as typed',
    },
  },
  '/api/props/add': {
    area: 'world',
    summary:
      'Adds an entry to a list a script keeps (at its end), or to a record by `key`: the value read as JSON, or else as words. Refused (403) for one of your own rank or higher, or what such a one carries.',
    params: {
      serial: 'a mobile or item serial',
      name: 'the list or record, as /props names it (data.book.pages)',
      value: 'the new entry, as typed',
      key: "a record's new entry's name",
    },
  },
  '/api/props/remove': {
    area: 'world',
    summary:
      'Takes an entry out of a list or record a script keeps, by its name (data.book.pages.2). Refused (403) for one of your own rank or higher, or what such a one carries.',
    params: { serial: 'a mobile or item serial', name: 'the entry, as /props names it' },
  },
  '/api/performance/settings': {
    area: 'server',
    summary:
      "Changes the profiler's settings, kept with the world: whether it measures, and from how many milliseconds a call's own time, a tick and a stall of the whole process count as slow work, to be logged and announced.",
    params: {
      enabled: 'optional: true or false',
      slowCallMs: 'optional: 1 to 10000',
      slowTickMs: 'optional: 10 to 10000',
      stallMs: 'optional: 50 to 60000',
    },
  },
  '/api/performance/reset': {
    area: 'server',
    summary: "Forgets the profiler's totals and the slow work it has seen, to measure afresh.",
  },
  '/api/performance/record': {
    area: 'server',
    summary:
      "Records the server's own CPU profile for some seconds (every function the process runs, measured or not), saved in the logs folder as a .cpuprofile and summed up in /performance; the server.profile event says when it is done. One at a time.",
    params: { seconds: '5 to 120' },
  },
  '/api/backup': {
    area: 'backups',
    summary:
      'Make a backup now. With orUpdate true, one kept from before an update of UOJS (kept-before-update-<time>.db): Backups to keep never prunes it, and the newest three such are kept.',
    params: { forUpdate: 'optional: true for a backup kept from before an update of UOJS' },
  },
  '/api/broadcast': {
    area: 'players',
    summary: 'Send a system message to everyone online.',
    params: { text: 'up to 200 characters' },
  },
  '/api/settings/update': {
    area: 'settings',
    summary:
      'Change settings. Network settings (where the server listens, the address given to clients, the login service) and the folders scripts are read from need the "protected" scope; the folder backups are copied to (backupCopyDir) needs "protected" and "backups:write" too. On a shard a host runs for a customer, a change to a setting its host decides is refused (400).',
    params: { changes: 'object of setting key to new value' },
  },
  '/api/settings/import': {
    area: 'settings',
    summary:
      "Take in another shard's settings file, as /settings/export makes it. With `dryRun` true nothing changes: `plan` says what would, each part checked on its own: the `settings` that would change (`key`, `label`, `from`, `to`, `applies` now or restart), the access `levels` added or changed (`change`, `details`), the `scriptSettings` and script `switches`, the `webhooks` added; how many of each are the `same` already; `refused`, each thing not taken with `part`, `what` and `reason` (no such setting in this UOJS, a value not valid here, one the host decides on a hosted shard, a level whose name another has); `era`, where the file's is not this shard's (an import never moves the world); `restartFor`, the settings that wait for a restart. Without it the plan is applied: the levels kept here and their order stay, scripts switched are read again once, and each webhook taken in gets a secret of its own, given back once in `webhookSecrets` (`id`, `url`, `host`, `secret`). A part the key may not read (levels: accounts:read; scripts: content:read; webhooks: events:read) is left out of the plan and refused; applying a change to a part needs that part's scope too (accounts:write, content:write, events:write; and for a setting as good as an action, that action's), else 403. Only the shard's Owner may import in the panel; applying needs the \"protected\" scope, as it changes who can control the shard. 400 for a file that is not a settings file.",
    params: {
      file: 'the settings file, as /settings/export gives it',
      dryRun: 'optional: true to see what would change, and change nothing',
    },
  },
  '/api/scripts/act': {
    area: 'content',
    summary:
      "One of a system's own actions, as /scripts/apis lists them: `system` and `action`, and its parameters beside them. Answers in the script's words. 400 for a parameter missing or not of its kind; 403 for one kept to admins, asked by a game master; 404 for no such system or action, or what the script says is not there; 409 for what the script will not do; 500 where the script went wrong.",
    params: {
      system: 'the system, by name',
      action: 'the action, by name',
    },
  },
  '/api/scripts/setting': {
    area: 'content',
    summary:
      'Change a setting one of the scripts offers, as /scripts lists them; it takes effect at once and is saved. With no value it goes back to what the script has. In the panel, for admins only.',
    params: {
      script: 'the script, as /scripts names it: "system:pets", "spell:fireball"',
      key: 'the setting',
      value: 'optional: a number, true or false, or words, as the setting takes',
    },
  },
  '/api/scripts/switch': {
    area: 'content',
    summary:
      "Switch a script off, or back on, and read the scripts again. One that is off is passed over; a shard's script that stood in for one of the game's lets the game's back in. Switching on one written for another era (listed under `outOfEra`) mixes it in: it is used beside the world's own era, and takes the place of any script of its name. In the panel, for admins only.",
    params: { ref: 'the script, by its `ref` in /scripts', on: 'true or false' },
  },
  '/api/era/change': {
    area: 'server',
    summary:
      'Move the world to a later era. The world is saved and a backup kept first, which pruning never removes; restoring it is the way back. A world nobody has played in may be set to any era that is built or being built. Scripts are read again for the new era. Needs the "protected" scope; in the panel, for admins only.',
    params: { era: 'the era, by key: t2a, uor, td, lbr, aos, se, ml, sa, hs, tol, ej' },
  },
  '/api/backups/restore': {
    area: 'backups',
    summary:
      'Start the world from a backup the next time the server starts: the world as it is then is kept as a backup first. With null, the asking is taken back. With `at` instead, the world starts as it was at that minute (the newest the change journal has at or before it): the backup made before it, carried forward by the journal; 409 where none can be. Needs the "protected" scope; in the panel, for admins only.',
    params: {
      backup: "the backup's file name, as /backups lists it, or null",
      at: 'or: a time, such as 2026-12-04T15:42:00Z',
    },
  },
  '/api/scripts/packages/connect': {
    area: 'content',
    summary:
      "Connect the shard to a member's account on uojs.dev, so that it can install the script packages they may download from its Resources. Answers with a code (`pending`: `code`, the page to type it on, `url`, and `urlComplete` with the code filled in, and when it runs out, `expiresAt`); the member types it there while signed in and approves it, and the shard is given a key of its own, kept in its data folder and never shown. GET /scripts/packages tells when it is connected. 409 on a shard a host runs, or with no scripts folder of its own; 502 where the site cannot be reached. In the panel, for admins only.",
    params: {
      name: 'optional: what the site shows the member the shard is called; the server name if not said',
    },
  },
  '/api/scripts/packages/cancel': {
    area: 'content',
    summary:
      'Stop waiting for the code /scripts/packages/connect gave. In the panel, for admins only.',
  },
  '/api/scripts/packages/disconnect': {
    area: 'content',
    summary:
      "Give up the shard's key, on the site too where it can be reached. The packages installed stay, and the list with them; syncing needs the shard connected again. 409 where it is not connected. In the panel, for admins only.",
  },
  '/api/scripts/packages/add': {
    area: 'content',
    summary:
      "Install a script package from the site's Resources, or move one listed to another version: it is fetched, checked, put in a folder of its own under `packages/` in the scripts folder, listed in `packages.json` pinned to that version and its files' digest, and the scripts are read again. Only a version the site's checks allow to be installed is given; one whose checks flagged something needs `acceptFlags` and the `digest` of the files whose flags were read. Answers what was `installed`, `updated` and `removed`, and any `problems`. 404 for a resource the member cannot see or download; 409 for one that is not a script package or no version of which may be installed, flags not accepted, files changed since the `digest` given, a key the site revoked (the shard is then disconnected) or 100 packages listed already; 502 where the site cannot be reached or sent what is not a package. In the panel, for admins only.",
    params: {
      resource: "the resource's number, or the address of its page on the site",
      version:
        'optional: the version, by its `id` in /scripts/packages/resource; the newest that may be installed if not said',
      acceptFlags:
        'optional: true, where staff have read what the checks flagged and install it anyway',
      digest:
        "needed with acceptFlags: the version's `digest` from /scripts/packages/resource, so the flags accepted are those of the files shown",
    },
  },
  '/api/scripts/packages/remove': {
    area: 'content',
    summary:
      'Take a package off the list, and its folder out of the scripts folder, and read the scripts again. 404 for one not listed. In the panel, for admins only.',
    params: { resource: "the resource's number" },
  },
  '/api/scripts/packages/sync': {
    area: 'content',
    summary:
      "Make the scripts folder match `packages.json`: a package missing or of another version is fetched (refused where its files on the site are not the digest pinned), one installed this way that is no longer listed is taken out, and the scripts are read again where anything changed. A folder under `packages/` without a package's note is the owner's own and is left alone. Packages a host installed before shards fetched their own (a `resource-<id>` folder in the scripts folder with the host's note) are listed at the version on the site whose files they are, put under `packages/`, and taken from where they were. Answers what was `installed`, `updated`, `removed` and `moved`, how many were `unchanged`, and the `problems`, each its `folder` and `message`. In the panel, for admins only.",
  },
  '/api/scripts/packages/update': {
    area: 'content',
    summary:
      'Move a listed package, or every one, to its newest version on the site, fetched and pinned as `/scripts/packages/add` does, and read the scripts again once. Every one leaves those whose newest version has flags to read for staff to choose under its versions, and says so in `problems`; one alone is refused with 409 for that. Answers as `/scripts/packages/sync` does. In the panel, for admins only.',
    params: { resource: "the resource's number; left out, every package listed (optional)" },
  },
  '/api/scripts/packages/adopt': {
    area: 'content',
    summary:
      'Keep a key the site made for this shard, handed over by the host that runs it, once the site says it knows it; then sync, which moves what the host installed before onto the list. Only the host asks this, through its login service: from a panel or an API key it is refused with 403.',
    params: { key: 'the key the site made' },
  },
  '/api/scripts/reload': {
    area: 'content',
    summary:
      "Read the scripts again, the game's own and the shard's. Creatures and items already in the world take up their kind's new behaviour at once; systems are taken down and set up afresh, keeping their records. In the panel, for admins only.",
  },
  '/api/content/reload': {
    area: 'content',
    summary: 'Read the content folder again. In the panel, for admins only.',
  },
  '/api/server/shutdown': {
    area: 'server',
    summary:
      'Save and stop the server: now, or after a countdown of `inSeconds` (up to a day) that tells the players in the game as it comes (at 30, 15, 10, 5, 2 and 1 minutes, then 30 and 10 seconds), with an optional `reason` (100 characters) in the first warning; event server.restart-scheduled. Gives back the `countdown` begun, as /status has it. 409 while another is counting down. Needs the "protected" scope.',
    params: {
      inSeconds: 'optional: seconds until it stops, 0 (now, the default) to 86400',
      reason: 'optional: a few words for the players, such as "Moving to a new machine"',
    },
  },
  '/api/server/restart/cancel': {
    area: 'server',
    summary:
      'Cancel the restart or shutdown counting down; the players in the game are told it is called off (event server.restart-cancelled). Gives back the one `cancelled`. 409 when none is.',
  },
  '/api/accounts/create': {
    area: 'accounts',
    summary: 'Create an account.',
    params: { account: 'name, 1 to 30 characters', password: '1 to 30 characters' },
  },
  '/api/accounts/password': {
    area: 'accounts',
    summary: 'Set an account password. For a staff account this needs the "protected" scope.',
    params: { account: 'name', password: 'the new password' },
  },
  '/api/accounts/ban': {
    area: 'accounts',
    summary:
      'Ban an account, for good or for a time, or lift the ban. The ban keeps who made it, when and why; its player is told until when and why, and put out of the game; it ends on its own when its time is up (account.banned, account.unbanned). For a staff account this needs the "protected" scope.',
    params: {
      account: 'name',
      banned: 'optional: false to lift the ban',
      minutes:
        'optional: how long the ban lasts, in whole minutes (at most ten years); left out with `until`, it is for good',
      until: 'optional: an ISO time the ban lasts until, in place of `minutes`',
      reason: 'optional: why, at most 300 letters; kept with the ban and in the account history',
    },
  },
  '/api/accounts/history': {
    area: 'accounts',
    summary:
      "An account's history of moderation on this shard, newest first: every jailing and release, squelch, freeze, kick, ban and lifting, warning, stop on paging, firewall entry covering an address it logged in from, and note written on it, each with `what`, `by`, `at`, `reason`, the `character` it was done to, a ban's `until` and a firewall `entry`; and how many `warnings`.",
    params: { account: 'name' },
  },
  '/api/accounts/linked': {
    area: 'accounts',
    summary:
      'The other accounts that have logged in from an address this one has, most addresses shared first: each `account`, the `addresses` shared and whether it is `banned`.',
    params: { account: 'name' },
  },
  '/api/accounts/comment': {
    area: 'accounts',
    summary:
      'Write a comment on an account, as the account the request is made with; or, with index, change one (or with no text remove it).',
    params: {
      account: 'name',
      text: 'up to 1000 characters',
      index: 'optional: which comment, from 0',
      at: 'optional: which comment, by its `time` as GET /accounts lists it, in place of `index`: safe when another has been removed meanwhile (404 if it is gone)',
    },
  },
  '/api/accounts/tag': {
    area: 'accounts',
    summary: 'Set a named value on an account; with no value the tag is removed.',
    params: {
      account: 'name',
      name: 'up to 40 characters',
      value: 'up to 200 characters, or empty',
    },
  },
  '/api/accounts/restrict': {
    area: 'accounts',
    summary:
      'Keep an account to logging in only from some addresses, or (with an empty list) from anywhere. For a staff account this needs the "protected" scope.',
    params: {
      account: 'name',
      addresses: 'a list of addresses, blocks such as 10.0.0.0/8 or patterns such as 192.168.*',
    },
  },
  '/api/firewall/add': {
    area: 'accounts',
    summary:
      'Put an address in the firewall: it is turned away as it connects, and whoever is in the game from it is disconnected.',
    params: {
      entry: 'an address, a block such as 10.0.0.0/8, or a pattern such as 192.168.* or 10.0.1-5.*',
      note: 'optional: why',
    },
  },
  '/api/firewall/remove': {
    area: 'accounts',
    summary: 'Take an entry out of the firewall.',
    params: { entry: 'the entry, as /security lists it' },
  },
  '/api/security/forgive': {
    area: 'accounts',
    summary:
      "Forget an address's failed logins, so its next login does not wait: on a shard with a login service, at the service too.",
    params: { address: 'the address' },
  },
  '/api/accounts/role': {
    area: 'accounts',
    summary:
      'Give an account an access level (`role`, the level\'s key: GET /api/levels lists them), or none (an empty `role`, or `player`) to take staff away. Only a level below your own, to an account below you; nobody raises or lowers their own (a login service\'s admin takes any level on a shard). Needs the power to give levels and the "protected" scope. Event account.changed (what: role).',
    params: {
      account: 'name',
      role: "the level's key: gm, admin, owner, one the shard made, or empty for none",
    },
  },
  '/api/levels': {
    area: 'accounts',
    summary:
      'The access levels in order, lowest first: Player (rank 0) to Owner, each with its `key`, `name`, `rank`, whether it is `fixed` (Player and Owner), what it `follows` for permissions it does not set (`player`, `gm`, `admin`, or `all` for Owner), the permissions it turns on or off (`set`), those it has (`has`), who holds it (`holders`), and whether you may change it (`mayChange`) or give it (`mayGive`). Also every permission there is (`permissions`: `key`, `kind` power, read, change, command or action, `group`, `label`, `help`, and `tier`, gm or admin, the old role that has it unless a level says otherwise), your own `rank`, and `ownerClaim`, true while the shard has no Owner and you may claim it.',
  },
  '/api/levels/save': {
    area: 'accounts',
    summary:
      'Make an access level (no `key`) or change one (`key`): its `name`, what it `follows` (`player`, `gm` or `admin`) and the permissions it turns on or off over that (`set`: each permission\'s key true or false). A new level goes just above `above` if said, else just below your own level. Only levels below your own, and only with permissions you hold. Needs the power to change levels and the "protected" scope; in the panel, your password. Event staff.levels.',
    params: {
      key: 'optional: the level to change; none makes one',
      name: 'its name, at most 32 characters',
      follows: 'player, gm or admin',
      set: 'optional: { "<permission>": true or false }',
      above: 'optional, for a new level: the key of the level it goes just above',
    },
  },
  '/api/levels/delete': {
    area: 'accounts',
    summary:
      'Delete an access level below your own that nobody holds (409 naming who does). Needs the power to change levels and the "protected" scope; in the panel, your password. Event staff.levels.',
    params: { key: "the level's key" },
  },
  '/api/levels/order': {
    area: 'accounts',
    summary:
      'Put the levels between Player and Owner in a new order (`keys`, lowest first, every one once). Levels as high as yours stay where they are. Needs the power to change levels and the "protected" scope; in the panel, your password. Event staff.levels.',
    params: { keys: "every level's key between Player and Owner, lowest first" },
  },
  '/api/levels/claim-owner': {
    area: 'accounts',
    summary:
      "On a shard from before access levels, with admins but no Owner: claim the Owner level with the code the server writes in its log. Only for one who may do everything; asks for your password again. 409 on a login service's shard, or one with an Owner.",
    params: { code: "the code from the server's log" },
  },
  '/api/accounts/gold': {
    area: 'accounts',
    summary:
      "From Time of Legends on: set an account's gold on this shard (`gold`), or change it by so much (`add`, less with a negative), in whole gold (a platinum is a billion). Its characters in the game see it at once (event account.gold, why staff). 409 before Time of Legends; 400 for a sum it cannot hold.",
    params: {
      account: 'name',
      gold: 'optional: the gold to set',
      add: 'optional: the gold to add',
    },
  },
  '/api/accounts/kind': {
    area: 'accounts',
    summary:
      "Set an account's kind on this shard: `full`, or `endless` for Endless Journey's free account (Publish 99), whose limits (two characters, a bank box of twenty things, no house, vendor or guild of its own, and the rest) a world of Endless Journey or later heeds. Event account.changed (what kind). 400 for another kind.",
    params: { account: 'name', kind: '"full" or "endless"' },
  },
  '/api/accounts/delete': {
    area: 'accounts',
    summary: 'Delete an account and its characters. Needs the "protected" scope.',
    params: { account: 'name' },
  },
  '/api/players/kick': {
    area: 'players',
    summary:
      'Disconnect a player (staff.kicked); one lingering after their connection closed leaves the world at once.',
    params: {
      serial: 'the character serial',
      reason: 'optional: why, kept in their account history',
    },
  },
  '/api/pages/handle': {
    area: 'players',
    summary:
      'Take a page on, as the account the request is made with: nobody else may handle it until it is abandoned or handled.',
    params: { id: 'the page number' },
  },
  '/api/pages/abandon': {
    area: 'players',
    summary: 'Give up a page you are handling, back to the queue.',
    params: { id: 'the page number' },
  },
  '/api/pages/handled': {
    area: 'players',
    summary: 'Mark a page you are handling as handled, which takes it from the queue.',
    params: { id: 'the page number' },
  },
  '/api/pages/delete': {
    area: 'players',
    summary: 'Delete a page nobody is handling.',
    params: { id: 'the page number' },
  },
  '/api/pages/answer': {
    area: 'players',
    summary:
      "Answer a page's sender: they are shown it in the game's Message window, now or when they come back (seven days at most). With `close`, the page then leaves the queue as answered (not one someone else is handling).",
    params: {
      id: 'the page number',
      text: 'what to tell them',
      predefined: 'or the number of a predefined response, from 0',
      close: 'optional: true to close the page as answered',
    },
  },
  '/api/pages/assign': {
    area: 'players',
    summary:
      'Assign a page to a staff account (help.assigned), or take the assignment off with no `account`. Handling a page assigns it to whoever handles it.',
    params: {
      id: 'the page number',
      account: 'optional: an account with a staff role here, or your own; leave out to unassign',
    },
  },
  '/api/pages/note': {
    area: 'players',
    summary:
      'Add a staff note to a page (help.noted): kept with it and its history, never shown to the player. 50 notes at most, 1,000 characters each.',
    params: { id: 'the page number', text: 'the note' },
  },
  '/api/pages/urgent': {
    area: 'players',
    summary:
      'Mark a page urgent, or not (help.urgent). Urgent pages come first in the queue, and so in the place each sender is told.',
    params: { id: 'the page number', urgent: 'true or false' },
  },
  '/api/pages/goto': {
    area: 'players',
    summary:
      "Take a staff character who is in the game to a page's sender, or to where the page was sent from.",
    params: { id: 'the page number', serial: 'the staff character', to: '"sender" or "location"' },
  },
  '/api/pages/predefined': {
    area: 'players',
    summary:
      'Set the predefined responses staff answer pages with, in the game and here: the whole list, in order.',
    params: { responses: 'a list of up to 50 { title, message }' },
  },
  '/api/characters/paging': {
    area: 'characters',
    summary: 'Stop a character paging staff from the help menu, or let them again (help.paging).',
    params: {
      serial: 'the character serial',
      squelched: 'true or false',
      reason: 'optional: why, kept in their account history',
    },
  },
  '/api/characters/magincia-message': {
    area: 'characters',
    summary:
      "From High Seas on: delete one of a character's New Magincia messages, as they may in the game. 404 for no such message; 409 where the new-magincia script is not running.",
    params: {
      serial: 'the character serial',
      id: "the message's `id`, as GET /api/character's maginciaMessages has it",
    },
  },
  '/api/characters/ethic': {
    area: 'characters',
    summary:
      'Give a character an ethic (Hero or Evil, for which they must be in the right faction), take it away, or set its life force and history. Only what is named changes.',
    params: {
      serial: 'the character serial',
      ethic: 'optional: "hero", "evil", or null to take it away',
      power: 'optional: life force, 0 to 100',
      history: 'optional: 0 to 1000000',
    },
  },
  '/api/characters/spellweaving': {
    area: 'characters',
    summary:
      "Teach a character Spellweaving, an arcanist's art, or take it away: without it a player cannot cast its spells. From Mondain's Legacy on (409 before). Online or not.",
    params: { serial: 'the character serial', learned: 'true to teach it, false to take it away' },
  },
  '/api/characters/veteran-reward': {
    area: 'characters',
    summary:
      "The veterans' rewards for a character's account, as staff: set how many rewards the account has chosen (chosen), give a reward by its id in GET /api/world's veteranRewards list into their pack, of its year and blessed, without counting it (give; 409-like refusal before its era), show them the list to choose from (offer), give Mondain's Legacy's half-year stat reward now (stat), or the veterans' titles their account has reached (titles; events reward.stat, reward.titles). In the game only.",
    params: {
      serial: 'the character serial',
      action: 'chosen, give, offer, stat or titles',
      chosen: 'for chosen: the count the account has chosen',
      reward: 'for give: the reward id',
    },
  },
  '/api/characters/title': {
    area: 'characters',
    summary:
      "Choose a character's title in a place of the titles menu, as they would (event titles.chosen): the paperdoll's prefix (a fame and karma title they have come to, as GET /api/character's titles.chosen keeps it, or null for the default), its suffix (a skill, or null to clear it and a champion's title), a champion title (a spawn, or harrower), the overhead name (skill:<skill> above 90, mastery, guild, or null) or the subtitle (skill:<skill>, guild, or null; a reward title is the player's own choice). From Stygian Abyss on (409 before). In the game only.",
    params: {
      serial: 'the character serial',
      place: 'prefix, suffix, champion, overhead or subtitle',
      title: 'what to show there, or null to clear it',
    },
  },
  '/api/characters/champion-title': {
    area: 'characters',
    summary:
      "Set a character's points toward a champion spawn's title (above 300, 600 and 800 its three titles; from Age of Shadows they fade by 90 a day) or their Harrower title of Evil (1 to 10, 0 for none); event titles.champion. In the game only.",
    params: {
      serial: 'the character serial',
      type: 'the spawn, as GET /api/character lists titles.spawns, or harrower',
      points: 'the points (for harrower, 0 to 10)',
    },
  },
  '/api/characters/mastery': {
    area: 'characters',
    summary:
      "Put a character on a mastery, learnt whole, as its quest does (a bard's: Provocation, Peacemaking or Discordance; before Time of Legends any other is forgotten), or take theirs away (null), ending the songs and abilities they have going; event mastery.chosen. From Time of Legends any of the nineteen, learnt to a `level` (1 to 3, 3 if not said), with `keep` learnt without leaving the mastery they are on, or with `primer` a primer of it given instead (never a bard's); every mastery learnt is kept. From Stygian Abyss on (409 before; `level`, `keep` and `primer` 409 before Time of Legends). In the game only (409 otherwise).",
    params: {
      serial: 'the character serial',
      mastery:
        'the mastery by its skill, as GET /api/character lists them under masteries.available, or null to take it away',
      level: 'optional, from Time of Legends: the level (volume) to learn it to, 1 to 3',
      keep: 'optional, from Time of Legends: true to learn it without leaving the mastery they are on',
      primer: 'optional, from Time of Legends: true to give a primer of it (of `level`) instead',
    },
  },
  '/api/characters/specialization': {
    area: 'characters',
    summary:
      "Teach a character what one of Publish 16's specialization books teaches, or take it away: Glassblowing or Masonry (made only by a grandmaster alchemist or carpenter who knows it), or digging sand or granite (by a grandmaster miner who knows it), or from Stygian Abyss basket weaving (a grandmaster tinker's baskets), Sutek's Mechanical Life Manual (mechanicalLife: the modified clockwork assemblies and the mechanical pets built of them) or gem mining (gemMining: a grandmaster miner's gems dug in place of ore; 409 before); events specialization.learned, specialization.forgotten. From Lord Blackthorn's Revenge on (409 before). Online or not.",
    params: {
      serial: 'the character serial',
      specialization:
        'glassblowing, masonry, sandMining, stoneMining, basketWeaving, mechanicalLife or gemMining, as GET /api/character lists them under specializations',
      learned: 'true to teach it, false to take it away',
    },
  },
  '/api/characters/recipe': {
    area: 'characters',
    summary:
      "Teach a character the recipe of one of the recipe scrolls of the world's era (Mondain's Legacy's 95, from Stygian Abyss the bowl of rotworm stew's, 500, and from Time of Legends the Valley of Eodon's twenty tailor's, 560 to 584), or every one, or take it away: without it a player cannot make the thing (events recipe.learned, recipe.forgotten). From Mondain's Legacy on (409 before). Online or not.",
    params: {
      serial: 'the character serial',
      recipe: 'the number of its scroll, as GET /api/character lists them under recipes, or "all"',
      learned: 'true to teach it, false to take it away',
    },
  },
  '/api/characters/ml-artifact': {
    area: 'characters',
    summary:
      "Give a character in the game one of Mondain's Legacy's twenty-one minor artifacts, as a named creature does: in their pack, else their bank box, else at their feet (event ml.artifact). From Mondain's Legacy on (409 before).",
    params: {
      serial: 'the character serial',
      artifact:
        'optional: its key, as GET /v1/world lists them under mlArtifacts ("blade dance", "pads of the cu sidhe"); one at random if not said',
    },
  },
  '/api/characters/item-set': {
    area: 'characters',
    summary:
      "Give a character in the game a piece of one of Mondain's Legacy's twelve item sets, or the whole set, in their pack (else at their feet). From Mondain's Legacy on (409 before).",
    params: {
      serial: 'the character serial',
      set: 'its key, as GET /v1/world lists them under itemSets ("acolyte", "grizzle", "virtue")',
      piece:
        'optional: the kind of one of its pieces, as itemSets lists them ("grizzle helm", "swiftflight"); every piece if not said',
    },
  },
  '/api/characters/virtue-artifact': {
    area: 'characters',
    summary:
      "Give a character in the game one of the virtue artifacts, as the seven dungeons' creatures do (event virtue.artifact), or with `points` set their points towards one. From Mondain's Legacy on (409 before).",
    params: {
      serial: 'the character serial',
      artifact:
        'optional: its key, as GET /v1/world lists them under virtueArtifacts ("katrinas crook", "valor gauntlets"); one at random if not said',
      points: 'optional: in place of an artifact, their points, from 0',
    },
  },
  '/api/world/ships': {
    area: 'world',
    summary:
      "Staff's hand on a ship, found by its serial or by any of its parts (its tillerman, wheel, hold, a plank, a rope, a galleon's pilot): `hits` sets its hit points (from High Seas on, its damage and a galleon's look following; event boats.damaged is not sent), `repair` mends it whole and ends any emergency repairs, `stop` stops it and has its pilot let go of the helm, `dock` dry docks it into its owner's pack (they must be in the game, and nobody aboard; what its hold held goes to their bank), `sink` takes it off the water for good (event boats.sunk). GET /api/world lists the ships under `ships`.",
    params: {
      serial: 'the ship, or any part of it',
      action: 'hits, repair, stop, dock or sink',
      hits: 'for hits: the hit points, from 0 to its most',
    },
  },
  '/api/world/cannons': {
    area: 'world',
    summary:
      "From High Seas on: staff's hand on a ship cannon, or on every cannon of a ship (by its serial or any of its parts): `arm` puts a cannon of a `size` on every free weapon pad of a galleon, as an NPC ship is armed (event cannons.placed); `ready` swabs, charges, loads (with `ammo`: cannonball, grapeshot, flame or frost) and primes it, nothing used up; `unload` empties it; `fire` lights its fuse, the shot going two seconds later with nobody behind it (events cannons.fired, cannons.hit); `repair` mends it whole; `remove` takes it away. From Endless Journey (Publish 104) the cannons are the culverin (light), carronade (heavy) and blundercannon (`massive`); `ready` readies, charges, loads and primes it as PREP does, the fuse burning a second and a half; `stock` empties its magazine and fills it with twenty each of powder charges, the `ammo` asked for and fuse cord. GET /api/world lists each ship's cannons under `ships[].cannons` (from Endless Journey each with its `kind`, whether `prepared`, the PREP step `paused`, who is `working` it and its `magazine`), and the kinds and ammunition under `cannons` (from Endless Journey with the `magazine`'s limits and kinds, `prepSeconds`, `fuseSeconds`, `workRange` and how many High Seas things were `converted` as the world came to it). 409 before High Seas.",
    params: {
      serial: 'a cannon, or a ship (or any part of it) for all its cannons',
      action: 'arm, ready, unload, stock (from Endless Journey), fire, repair or remove',
      size: 'for arm: light (the default) or heavy; from Endless Journey massive, the blundercannon',
      ammo: 'for ready and stock: cannonball (the default), grapeshot, flame or frost',
    },
  },
  '/api/world/npc-ships': {
    area: 'world',
    summary:
      "From High Seas on: staff's hand on the pirates' and merchants' ships. `spawn` puts one out in a stretch of sea (`zone`, its key as GET /api/world's `npcShips.zones` lists them) or at a spot of open water (`sort`, `map`, `x`, `y`), with its captain, crew, cannons and hold (event npc-ships.spawned); `sink` sends one down with its crew (`serial`: the ship or any part of it; event npc-ships.sunk); `clear` sinks them all; `round` fills every open stretch of sea short of its number, as the spawner does every fifteen minutes; `boards` places the Sea Market's bounty boards on Felucca and Trammel (placed with its people too), `unboards` takes them away. 409 before High Seas.",
    params: {
      action: 'spawn, sink, clear, round, boards or unboards',
      zone: 'for spawn: a stretch of sea by its key (trammel jhelom pirates, tokuno merchants and the rest)',
      sort: 'for spawn at a spot: pirate (the default) or merchant',
      map: 'for spawn at a spot: the map',
      x: 'for spawn at a spot',
      y: 'for spawn at a spot',
      serial: 'for sink: the ship, or any part of it',
    },
  },
  '/api/world/sea-market': {
    area: 'world',
    summary:
      "From High Seas on: place the Sea Market's people, whom the world's spawns leave out (a dockmaster, a shipwright, a boat painter, a docks alchemist, two crab fishers, the Winds Tavern's keeper and the officer who gives the pirates' bounty quest on Felucca and on Trammel, and the docks alchemists by five towns' docks, and from Endless Journey Britain's and Moonglow's), as spawners where none stands, and its bounty boards; with remove, take those spawners and boards away. The answer's made is how many were placed (0 for none), and already is true where they stood already. 409 before High Seas.",
    params: { remove: 'optional: true to take them away' },
  },
  '/api/world/sea-bosses': {
    area: 'world',
    summary:
      "From High Seas on: staff's hand on the sea bosses. `place-altars` puts Corgul's altar in Coventus (2453, 865) on Felucca and Trammel where none stands; `remove-altars` takes them away (and ends any raising); `reset-corgul` puts everyone off his island, takes Corgul and his soulbound away and readies the altars; `reset-charybdis` ends the search for her (and takes her away) so the Oracle of the Sea may seek her again. 409 before High Seas.",
    params: { action: 'place-altars, remove-altars, reset-corgul or reset-charybdis' },
  },
  '/api/world/arenas': {
    area: 'world',
    summary:
      "From High Seas on: the arenas of Publish 73 (the Lost Lands on Trammel and Felucca, Haven and Ocllo). `raise` places an arena's stone, exit banners and Arena Manager (one `arena`, or all) where none stand (event arenas.raised; the answer's made and already, as for the other placings); `lower` takes them away (arenas.lowered); `cancel` calls off every duel under way or waiting at an `arena`; `reset` clears an `arena`'s rankings. 409 before High Seas.",
    params: {
      action: 'raise, lower, cancel or reset',
      arena:
        'for cancel and reset (optional for raise and lower): lost-lands-trammel, lost-lands-felucca, haven or ocllo',
    },
  },
  '/api/world/fire-casino': {
    area: 'world',
    summary:
      "From High Seas on: Fortune's Fire Casino (Publish 78; Dice Rider from Publish 79) on Trammel's Fire Island. `place` puts up its two tents, cashiers, dealers, drinks girls, house rules book and hitching post (event fire-casino.placed); `remove` takes them away (fire-casino.removed); `chips` sets a player's chips (`serial`, `chips`; fire-casino.chips). 409 before High Seas or where Trammel is not open; 404 for a player not in the game.",
    params: {
      action: 'place, remove or chips',
      serial: 'for chips: the player, in the game',
      chips: 'for chips: how many, 0 or more',
    },
  },
  '/api/world/artisan-festival': {
    area: 'world',
    summary:
      "From Time of Legends on: the Artisan Festival (Publish 95, with Endless Journey's additions of Publishes 103, 107, 109 and 111). Whether it runs is the artisan-festival script's `running` setting (off, on, or in season from 1 December, 31 days in Time of Legends and 36 from Endless Journey); while it runs it goes round the loyalty cities by itself, three days in each and seventeen hours for the gifts, taking its `cityGold` setting (1,000,000) from each city's treasury as it comes there. `start` begins a round now; `claim` ends the city's three days now, draws the raffle and sets out Santa's Gift Bag (event artisan-festival.drawn); `next` goes on to the next city whose treasury can fund it (artisan-festival.began, .unfunded); `grow` grows the tree a stage; `stop` ends the round, its tree and elf taken away. 409 before Time of Legends, or when it cannot be done now.",
    params: { action: 'start, claim, next, grow or stop' },
  },
  '/api/world/huntmaster': {
    area: 'world',
    summary:
      "From High Seas on: the Huntmaster's Challenge (Publish 88). `place` puts the Huntmaster and the Ranger's Guild's trophy tables and displays in Skara Brae on Felucca and Trammel; `remove` takes them away; `end-month` ends this month's contest now, each lead (ties and all) a point for its hunter (event huntmaster.month-ended); `reset` clears this month's leads with no points. 409 before High Seas.",
    params: { action: 'place, remove, end-month or reset' },
  },
  '/api/world/treasures-of-doom': {
    area: 'world',
    summary:
      "From High Seas on: the Treasures of Doom (Publish 87). Whether it runs is the treasures-of-doom script's `running` setting (off, on, or in season, 21 October to 6 December); while it runs its camp is placed by itself. `place` places the research camp, Owain's monastery and the clay vases now (only while it runs); `remove` takes them away; `vases` lays the missing clay vases now; `points` sets a player's points (`serial`, `points`); `artifact` gives a player an Artifact of Doom (`serial`, optional `budget`); `reward` gives a player one of Carey's rewards (`serial`, `key`: lantern of light, tincture of silver, antique documents kit, title 1155603, title 1155600, title 1155602, crook of humility, scepter of pride, cloak of light, boots of escaping or sterling silver ring). 409 before High Seas; 404 for a player not in the game.",
    params: {
      action: 'place, remove, vases, points, artifact or reward',
      serial: 'for points, artifact and reward: the player, in the game',
      points: 'for points: 0 or more',
      budget:
        'optional, for artifact: the random item generator budget, 1 to 1450 (300 if not said)',
      key: "for reward: the reward's key",
    },
  },
  '/api/world/honesty': {
    area: 'world',
    summary:
      "From High Seas on: Honesty's lost items (Publish 72). `place-boxes` puts the lost and found boxes in the eight virtue towns' banks on Felucca and Trammel; `remove-boxes` takes them away; `generate` lays lost items about the land now, up to the honesty script's `lostItems` setting (event honesty.generated); `clear` takes every lost item lying on the ground away. 409 before High Seas.",
    params: { action: 'place-boxes, remove-boxes, generate or clear' },
  },
  '/api/world/the-ritual': {
    area: 'world',
    summary:
      "From High Seas on: the Ritual, Ter Mur's quests for Queen Zhah's ritual. `place` puts the Crystal Lotus's tiles and pedestal, its teleporters, the standard on Trammel's Fire Island that leads to the Dryad Queen's bower, and the blockers of Bexil's playground; `remove` takes them away; `oakwhisper` places Queen Oakwhisper, the Dryad Queen, at a spot (`map`, Ter Mur if not said, `x`, `y`, optional `z`). The givers and the Night Terrors come with the world's spawns. 409 before High Seas or where Ter Mur is not open.",
    params: {
      action: 'place, remove or oakwhisper',
      map: 'optional, for oakwhisper: the map (5, Ter Mur, if not said)',
      x: 'for oakwhisper',
      y: 'for oakwhisper',
      z: 'optional, for oakwhisper',
    },
  },
  '/api/world/bulk-orders': {
    area: 'world',
    summary:
      "From High Seas on (Publish 74): `cache` sets how many bulk orders a trade's vendors keep for a player (`serial`, in the game; `trade`: Blacksmith or Tailoring, and from Time of Legends Alchemy, Carpentry, Cooking, Fletching, Inscription or Tinkering too; `count`, 0 to 3); `clear-scrutiny` takes a vendor out from under the Guild's scrutiny, so it takes bribes again (`vendor`: its serial, as GET /api/world's `bulkOrders` lists it). From Time of Legends (Publish 95), `points` sets a player's way of banking (`mode`: enabled, disabled or automatic) and a trade's points `banked` or the reward `owed` of an order not yet claimed (0 for none), as GET /api/characters/:serial's `bulkOrderPoints` shows them. 409 before High Seas (and for `points` before Time of Legends); 404 for a vendor that has taken no bribes.",
    params: {
      action: 'cache, clear-scrutiny or points',
      serial: 'for cache and points: the player',
      trade: 'for cache, and points of a trade: the trade',
      count: 'for cache: 0 to 3',
      vendor: "for clear-scrutiny: the vendor's serial",
      mode: 'optional, for points: enabled, disabled or automatic',
      banked: "optional, for points: the trade's banked points",
      owed: 'optional, for points: the reward owed, in points (0 for none)',
    },
  },
  '/api/world/shame': {
    area: 'world',
    summary:
      "From High Seas on: Shame's revamp (Publish 73). `place` puts its three Guardian's Altars and three cave troll walls on Felucca and Trammel where none stand (the answer's made and already, as for the other placings); `remove` takes them away with their guardians and trolls; `reset` sends a raised guardian away and readies the altars (of a `level` and `map`, or all); `raise-walls` stands every wall again. 409 before High Seas.",
    params: {
      action: 'place, remove, reset or raise-walls',
      level: 'optional, for reset: 1, 2 or 3',
      map: 'optional, for reset: 0 (Felucca) or 1 (Trammel)',
    },
  },
  '/api/world/wrong': {
    area: 'world',
    summary:
      "From High Seas on: Wrong's revamp (Publish 74). `place` puts the Prison of Nightmares' vanishing maze walls, barred doors and cell, the treasure room's seven chests (filled and locked), the prisoners' bedrolls and the stealable Blankets of Darkness and Torture Racks on Felucca and Trammel; `remove` takes them away; `bedrolls` lays the bedrolls out afresh; `refill` fills and locks the treasure room's chests again. 409 before High Seas.",
    params: { action: 'place, remove, bedrolls or refill' },
  },
  '/api/world/void-pool': {
    area: 'world',
    summary:
      "From High Seas on: Covetous's revamp and the Void Pool (Publish 76). `place` puts the pool, Vela in Cove (as a spawner) and Cora's lair on Felucca and Trammel; `remove` takes them away and ends any battle; `start` begins a battle now (on a `map`, or both); `end` loses the battle now, with its points given (void-pool.lost); `clear-stats` forgets the scores and records. 409 before High Seas.",
    params: {
      action: 'place, remove, start, end or clear-stats',
      map: 'optional, for start, end and clear-stats: 0 (Felucca) or 1 (Trammel)',
    },
  },
  '/api/world/despise': {
    area: 'world',
    summary:
      "From High Seas on: Despise's revamp (Publish 78, Trammel). `place` puts the good and evil stone ankhs, the gates between the levels, the mysterious wisp by the entrance (as a spawner) and its stock (the answer's made and already); `remove` takes them away and ends any battle; `call` sounds the Call to Arms now; `end` ends the Final Battle, sending everyone in the depths to their stronghold; `restock` fills the wisp's shop afresh; `points` sets a character's (`serial`) Dungeon Crystal Points of Despise (`points`), in the game or not. 409 before High Seas.",
    params: {
      action: 'place, remove, call, end, restock or points',
      serial: 'for points: the character',
      points: 'for points: how many',
    },
  },
  '/api/world/exodus-encounter': {
    area: 'world',
    summary:
      "From High Seas on: the Exodus Encounter (Publish 79). `place` raises Clockwork Exodus in Ver Lor Reg and places the Exodus Dungeon's 39 Nexus machines and keypunch reader (the answer's made and already); `remove` takes all of it away, with the supply caches and any summoning tome; `raise` puts Exodus back now; `reset` ends the standing tome and opens the join gate again. 409 before High Seas.",
    params: { action: 'place, remove, raise or reset' },
  },
  '/api/world/exploring-the-deep': {
    area: 'world',
    summary:
      "From High Seas on: Exploring the Deep (Publish 83). `place` puts Hepler Paulson and the chain's five other people (as spawners), Cousteau Perron's house and camp, the Sorcerer's Dungeon's reagents, plates and chest, Gravewater Lake's whirlpool and signs, and the BMV Ararat's ladders, doors, lockers and barrels, winch, lever and hatch (the answer's made and already); `remove` takes them away; `reset` takes the chain's creatures away, readies the lockers and plates and empties the winch. 409 before High Seas.",
    params: { action: 'place, remove or reset' },
  },
  '/api/world/blackthorn-dungeon': {
    area: 'world',
    summary:
      "From High Seas on: Castle Blackthorn's dungeon (Publish 85) and the invasions sealed in it. `start` begins an invasion (on a `map`, of a `city` and an `invasion` kind, or at random); `end` ends one (the next begins within a minute while the invasions setting is on); `place-fixtures` and `remove-fixtures` place or take away the dungeon's doors and blockers; `points` sets a character's (`serial`) Blackthorn points (`points`). 409 before High Seas.",
    params: {
      action: 'start, end, place-fixtures, remove-fixtures or points',
      map: 'optional, for start and end: 0 (Felucca) or 1 (Trammel)',
      city: 'optional, for start: moonglow, britain, jhelom, yew, minoc, trinsic, skara brae, new magincia or vesper',
      invasion:
        'optional, for start: the kind (dragons, undead, elemental, daemon, orc, wildlings, frost, arachnid, fey, nature)',
      serial: 'for points: the character',
      points: 'for points: how many',
    },
  },
  '/api/world/character-statues': {
    area: 'world',
    summary:
      "From Mondain's Legacy on: takes down a veteran's character statue (a sixth year's reward, Publish 42) by its `id`, as GET /api/world lists them under veteranRewardItems.statues; its deed, which may restore it, is left where it stood. 409 before Mondain's Legacy; 404 for no such statue standing.",
    params: { id: 'the statue, by its id' },
  },
  '/api/world/treasures-of-khaldun': {
    area: 'world',
    summary:
      "From Endless Journey on: the Treasures of Khaldun (Publish 101). While the treasures-of-khaldun script's `running` setting runs it (off, on, or in season, from its `seasonStarts`, 10-01, for its `seasonDays`, 61), the Researcher, the Lead Investigator and Krett the Tinker stand at the camp before Khaldun (on Trammel, or Felucca without it), Khal Ankur's champion spawn stands deep in Khaldun on both facets (its creatures harmed only by Caddellite; on Felucca four of his six scrolls are 120s, all its scrolls shard bound), Caddellite is gathered in the Lost Lands with Caddellite tools and worked in the camp, Khaldun's creatures give Artifacts of the Cult, which the Researcher takes for points, and five hidden chests lie in Khaldun on each facet. The camp's pieces, guards and fences (only a wearer of the RBG Detective Branch credential, Going Gumshoe's reward, passes in), and Khaldun's spawn on Trammel, are there from Endless Journey whether or not it runs. `place` places its people, spawns and chests now (while it runs); `remove` takes them away; `camp` lays the camp again; `chests` hides the chests afresh; `points` sets a player's points (`serial`, `points`); `artifact` gives a player an Artifact of the Cult (`serial`, optional `budget`); `reward` gives a player one of the Researcher's rewards (`serial`, `key`: first aid belt, mask of khal ankur, pendant of khal ankur, title 1158682, title 1158684, title 1158683, cultists ritual tome, sterling silver ring, talons of escaping or boots of escaping). Told as treasures-of-khaldun.artifact, .turned-in, .reward, .meteorite, .chest, .placed and .removed, and going-gumshoe.placed and .removed. GET /api/world shows it under treasuresOfKhaldun and goingGumshoe, and GET /api/character a player's points under treasuresOfKhaldun and Going Gumshoe under goingGumshoe. 409 before Endless Journey or when it is not running or placed; 404 for a player not in the game.",
    params: {
      action: 'place, remove, camp, chests, points, artifact or reward',
      serial: 'for points, artifact and reward: the player, in the game',
      points: 'for points: 0 or more',
      budget: 'for artifact: its budget, 1 to 1450 (300 if not said)',
      key: "for reward: the reward's key",
    },
  },
  '/api/world/astronomy': {
    area: 'world',
    summary:
      "From Endless Journey on: astronomy (Publish 101). The shard's thousand constellations are made once, each seen in one period of the night at one right ascension and declination; Willebrord the Astronomer's tent stands by the Moonglow Telescope on Trammel (Felucca without it), with its telescope (anyone's to look through), a brass orrery, the constellation ledger and his primer. A star chart, made with a mapmaker's pen, charts what a telescope shows; named, Willebrord records its discovery in the ledger and gives the telescope recipe (465) and the Astronomer title deed. `place` and `remove` the tent; `reset` makes the constellations afresh and empties the ledger; `forget` takes a discovery out of the ledger by its constellation's `id`; `chart` gives a player in the game a star chart of a constellation. GET /api/world shows it under astronomy. Told as astronomy.charted, .named, .discovered, .forgotten, .reset, .placed and .removed. 409 before Endless Journey; 404 for no such constellation, discovery or player.",
    params: {
      action: 'place, remove, reset, forget or chart',
      id: "for forget and chart: the constellation's number",
      serial: 'for chart: the player, in the game',
    },
  },
  '/api/world/krampus-encounter': {
    area: 'world',
    summary:
      "From Endless Journey on: the Krampus encounter (Publish 103, with Publish 107's and 111's rewards). While the krampus-encounter script's `running` setting runs it (off, on, or in season, from its `seasonStarts`, 12-01, for its `seasonDays`, 60), trade crates are gift boxes and the trade routes' ambushers come in waves, one for each `ordersPerWave` orders delivered (5): frost spiders and ooze, snow and ice elementals, frost trolls and ice serpents, white wyrms and ice fiends, Krampus's minions; then an ambush on Trammel (Felucca without it), not at sea nor in the Lost Lands, sights Krampus, who comes five minutes on with three to five guardians, who keep him from harm, and two frost drakes. Meanwhile no trade order is given. His fall rewards each trader with a right to his loot, by the orders they delivered since he last fell (three or more, surely). `summon` calls him now beside a player (`serial`) or at `map`, `x` and `y`; `remove` takes him (or his coming) away; `orders` sets the orders counted; `reward` gives a player one of his rewards, drawn or by its `key`. GET /api/world shows it under krampusEncounter. Told as krampus-encounter.sighted, .came, .fell, .gone and .reward. 409 before Endless Journey, or with Krampus already standing; 404 for no player or no Krampus.",
    params: {
      action: 'summon, remove, orders or reward',
      serial: 'for summon (beside them) and reward: the player, in the game',
      map: 'for summon at a spot: the facet',
      x: 'for summon at a spot',
      y: 'for summon at a spot',
      orders: 'for orders: 0 or more',
      key: 'for reward, optional: barbed whip, bladed whip, spiked whip, minion hat recipe, minion boots recipe, minion talons recipe, minion earrings recipe, title nice, title naughty, title punisher, coin purse, barbed whip recipe, spiked whip recipe, bladed whip recipe or shield orb recipe (drawn by weight if not said)',
    },
  },
  '/api/world/forsaken-foes': {
    area: 'world',
    summary:
      "From Endless Journey on: Forsaken Foes (Publish 106). While the forsaken-foes script's `running` setting runs it (off by default; on, or in season from its `seasonStarts`, 09-17, for its `seasonDays`, 189), Rising Tide's crews, Osiredon, Charybdis and Corgul are Soulbound, and so are a plunder beacon's spawn and a treasure chest's untameable guardians as they come; a Soulbound creature killed by a player (or their pet) gives a twentieth of its most hits as soul to an ethereal soulbinder at the top of their pack; the Fellowship Adept and the Ethereal Soulcleanser stand in East Britain on Trammel and Felucca, the soulcleanser paying a hundred Fellowship Silver to the point and the Adept's shop selling the Tincture of Silver, the Pumpkin Cannon and Rowboat, the ale, the helm, the Exploding Jack o' Lantern, three titles and six tailoring recipes. From the era whether or not it runs, the Mining Cooperative in Minoc sells ethereal sand (5,000 to an account until Corgul falls), Corgul showers it where he falls, and the sea bosses drop the new recipes, the coconut crab statuette, the rum and the mempo a time in ten. `place` and `remove` the Fellowship; `restock` gives the Cooperative a new shipment; `silver` adds `amount` (or takes it, less than none) to a player's (`serial`) silver; `soul` fills a player's soulbinder by `points` (100 if not said); `reward` gives a player a shop reward by its `key` (as GET /api/world's forsakenFoes.rewards list them). GET /api/world shows it under forsakenFoes. Told as forsaken-foes.soul, .cleansed, .reward, .sand, .shipment, .crab, .placed and .removed. 409 before Endless Journey or (for place) when it is not running; 404 for no such player or reward.",
    params: {
      action: 'place, remove, restock, silver, soul or reward',
      serial: 'for silver, soul and reward: the player, in the game',
      amount: 'for silver: how much to add (less than none takes it away)',
      points: 'for soul, optional: points of a hundred (100 if not said)',
      key: 'for reward: tincture, pumpkin cannon, pumpkin rowboat, jack o lantern helm, pumpkin spice ale, exploding jack o lantern, captain, commander, ensign, or one of the six recipes (cowl of the mace and shield recipe and the rest)',
    },
  },
  '/api/world/aquarium': {
    area: 'world',
    summary:
      "From Mondain's Legacy on: an aquarium, by its first piece's `serial` (as GET /api/world's aquariums.tanks list them). `evaluate` reckons it now (its food and water every other day, a hatching or a death on the days between); `feed` and `water` give it a unit of food or water; `fill` gives it as much of each as keeps it; `vacation` sets its vacation days (`days`, 0 to 7; 7 if not said); `empty` takes out all it holds. Told as aquariums.placed, .evaluated, .hatched, .died, .reward and .caught. 409 before Mondain's Legacy; 404 for no such aquarium.",
    params: {
      action: 'evaluate, feed, water, fill, vacation or empty',
      serial: "the aquarium's first piece",
      days: 'for vacation, optional: 0 to 7',
    },
  },
  '/api/world/jolly-roger': {
    area: 'world',
    summary:
      "From Endless Journey on: Jolly Roger (Publish 107, with Publish 108's renouncing). While the jolly-roger script's `running` setting is on (the default), Admiral Jack's wreck, Iver's Rounding with Shamino's spirit (and five ghosts from midnight to four by the game's clock), Sherry the Mouse with her eight lutes and strongbox in Castle British stand on Trammel and Felucca, and Castle Sallé Dacil with its secret door and the Well of Souls with Hawkwind and the Ankh of Sacrifice in Ilshenar; a tenth of the treasure maps' chests hold a mysterious fragment, and eight laid at the shrine of their colour lure out an army of the Fellowship: three masters, each with ten henchmen, blessed until those fall. Each player with a right to a master's loot nearby is credited with an army at that shrine and given one to three Fellowship minor artifacts. The shrine laid at most gives a virtue title, renounced by saying \"I renounce virtue\" at the Chaos Shrine; eight armies at the title's shrine claim the Tabard of Virtue at the ankh, and three at every shrine the Cloak of the Virtuous. `place` and `remove` what it raises; `battle` lures an army out at a `shrine` now (on `map` 0 or 1) and `end` takes it away; `fragment` gives a player (`serial`) a fragment, of a `shrine` if said; `record` sets a player's `fragments` and `armies` at a `shrine`. GET /api/world shows it under jollyRoger. Told as jolly-roger.placed, .removed, .laid, .battle, .bested, .won, .ended, .title, .renounced, .tabard, .converted, .cloak, .music and .blessed. 409 before Endless Journey, when it is not running, or with a battle fought there already; 404 for no such shrine or player.",
    params: {
      action: 'place, remove, battle, end, fragment or record',
      shrine:
        'for battle, end and record (and fragment, optional): honesty, compassion, valor, justice, sacrifice, honor, spirituality or humility',
      map: 'for battle and end: 0 (Felucca) or 1 (Trammel); Trammel, or Felucca without it, if not said',
      serial: 'for fragment and record: the player, in the game',
      fragments: 'for record: the fragments they have laid at the shrine',
      armies: 'for record: the armies they have bested at the shrine',
    },
  },
  '/api/world/rising-tide': {
    area: 'world',
    summary:
      "From Endless Journey on: Rising Tide (Publish 104, with Publish 110's rewards). While the rising-tide script's `running` setting is on (the default), the Black Market Merchant stands outside Buccaneer's Den's bank on Felucca and Trammel and the plunderbeacons are kept at their numbers in their zones (five south of Britannia on each facet, three in each of four about Tokuno); maritime trade cargo comes from them and from the pirates' and merchants' ships, and the merchant buys it for doubloons (300,000 at most) and sells his rewards. `place` places the merchants and beacons now (while it runs); `remove` takes them all away; `beacon` puts out a plunderbeacon in a `zone` (trammel, felucca, tokuno 1 to tokuno 4) or at a spot (`map`, `x`, `y`) (event rising-tide.beacon); `sink` takes a beacon away by its `id`; `doubloons` sets a player's doubloons (`serial`, `doubloons`); `cargo` gives a player a cargo (`serial`, optional `quality`: grandmaster, exalted, legendary or mythical); `reward` gives a player one of the merchant's rewards (`serial`, `key`, as GET /api/world's risingTide.rewards list them). Told as rising-tide.cargo, .sold, .donated, .reward, .beacon, .sunk, .triton, .placed and .removed. GET /api/world shows it under risingTide. 409 before Endless Journey or when it is not running; 404 for a player not in the game or a beacon not standing.",
    params: {
      action: 'place, remove, beacon, sink, doubloons, cargo or reward',
      zone: 'for beacon: trammel, felucca, tokuno 1, tokuno 2, tokuno 3 or tokuno 4',
      map: 'for beacon, in place of zone: the map, with x and y',
      x: 'for beacon: where',
      y: 'for beacon: where',
      id: 'for sink: the beacon, as GET /api/world lists it',
      serial: 'for doubloons, cargo and reward: the player, in the game',
      doubloons: 'for doubloons: 0 to 300000',
      quality: 'for cargo: grandmaster, exalted, legendary or mythical (at random if not said)',
      key: "for reward: the reward's key",
    },
  },
  '/api/world/town-cryer': {
    area: 'world',
    summary:
      "From Endless Journey on: the Town Cryer (Publish 99), the paper the town criers hand out. `em` posts an article to its EM Events section (`title`, `body1` to `body3`, at least one, lasting `days`, 1 to 30; fifteen at once), or with `id` changes one; `greeting` writes a greeting of the shard's own, shown to every player coming into the game until it runs out (`title`, `body1` to `body3`, an http or https `link` with its `linkText`, lasting `days`, 1 to 30), or with `id` changes one (`days` may be left out to keep its time); `remove` takes away anything posted (`section`: em, city, guild or greeting; `id`); `bar` keeps a guild from posting and takes its notice away (Publish 99: \"Inappropriate posts cause the guild to lose posting permission\"), and `unbar` lets it post again (`guild`, by its id). Governors post their cities' news and guilds' leaders and warlords their events from a crier's menu in the game. Told as town-cryer.posted, .changed, .removed and .barred. GET /api/world shows it under townCryer. 409 before Endless Journey, or when the post will not do; 404 for nothing of that id.",
    params: {
      action: 'em, greeting, remove, bar or unbar',
      title: 'for em and greeting: the headline',
      body1: 'for em and greeting: the first paragraph',
      body2: 'for em and greeting: the second paragraph, if any',
      body3: 'for em and greeting: the third paragraph, if any',
      days: 'for em and greeting: how many days it lasts, 1 to 30',
      link: 'for greeting: an http or https address, if any',
      linkText: "for greeting: the link's words",
      id: 'for em and greeting, to change one; for remove, the one to take away',
      section: 'for remove: em, city, guild or greeting',
      guild: "for bar and unbar: the guild's id",
    },
  },
  '/api/world/britain-commons': {
    area: 'world',
    summary:
      "From Endless Journey on: Britain Commons (Publish 99), the open square south-east of the First Bank of Britain on Trammel. `place` places its banker at the hall's desk and its stable master by the stable's hitching post (placed at once in a world of the era with Trammel open); `remove` takes them away. Told as britain-commons.placed and .removed. GET /api/world shows it under britainCommons. 409 before Endless Journey.",
    params: { action: 'place or remove' },
  },
  '/api/world/town-cryer-quests': {
    area: 'world',
    summary:
      "From Endless Journey on: the Town Cryer's quests (Publish 99). `place` places their givers on Trammel and Felucca (Morz the Lord Commander, Arnold of the Royal Britannian Guard, the Sheriff of Minoc, the Legendary Cartographer and the Master Provisioner), the would-be paladin's remains in Shame and Bennet Yardley's corpse in Wrong (placed at once in a world of the era); `remove` takes them away. Told as town-cryer-quests.placed, .removed and .potion. GET /api/world shows them under townCryerQuests. 409 before Endless Journey.",
    params: { action: 'place or remove' },
  },
  '/api/world/account-vaults': {
    area: 'world',
    summary:
      "From Endless Journey on: the account vaults (2018). A vault holds 125 items for every character of an account on this shard, rented from a Vault Manager at nine banks (Britain Commons, Delucia, New Haven, Minoc, Moonglow, Trinsic, Yew, Wind; Royal City's placed by staff), one per account at each, for the account-vaults script's `rent` in gold (1,000) a `days` month (30), paid from the vault rent account (`most` 6,000) or a vault token; unpaid it is past due for `graceHours` (168), then its contents go up for auction (`auctionHours` 8, from `auctionStart` 1,000) at the twelve auction vaults of Britain Commons' gazebo. `place` lays out the managers, vaults and auction vaults not yet placed (done by itself at start); `remove` takes away the managers, the vaults nobody rents and the free auction vaults; `assign` gives a free vault (`vault`) to an `account` for `days` (the setting's month if not said) without rent; `balance` sets a rented vault's rent account (`balance`, gold; enough pays a past due rent); `due` sets when its rent is next due, `days` from now (and ends past due); `past-due` puts it past due now, its renter told by mail; `auction` puts its contents up for auction now (or frees it, empty); `release` ends the rental, what it held going in a chest to the bank box of the account's first character; `tokens` sets an `account`'s vault tokens (0 to 3). Told as account-vaults.rented, .charged, .deposited, .withdrawn, .past-due, .claimed, .auctioned, .freed, .token, .prize, .lost and .placed, and the auction's as auction-safe.started, .bid, .ended, .claimed and .returned. GET /api/world shows it under accountVaults; a character's read under accountVaults. 409 before Endless Journey or for a vault in the wrong state; 404 for no such vault or account; 400 for a number out of bounds.",
    params: {
      action: 'place, remove, assign, balance, due, past-due, auction, release or tokens',
      vault:
        'for assign, balance, due, past-due, auction and release: the vault, as GET /api/world lists it',
      account: 'for assign and tokens: the account',
      days: 'for assign: how long it is theirs (optional); for due: days from now',
      balance: 'for balance: the gold its rent account holds',
      tokens: 'for tokens: 0 to 3',
    },
  },
  '/api/world/sorcerers-dungeon': {
    area: 'world',
    summary:
      "From Time of Legends on: the Treasures of the Sorcerer's Dungeon (Publish 98). While the sorcerers-dungeon script's `running` setting runs it (off, on, or in season, from its `seasonStarts`, 08-15, for its `seasonDays`, 92), the Researcher and his camp stand outside the dungeon in Ilshenar, its rooms wake one at a time (troops, fifteen at most, until seventy fall, then the room's leader; the next room one to three minutes after him; Jack the Pumpkin King's the last), its creatures give Artifacts of Enchanted Origin and the Researcher takes them for points. `place` places the Researcher and camp now (while it runs); `remove` takes them away with every creature of the rooms; `room` wakes a room by its number (`index`, 0 to 8) in place of the one awake; `leader` brings the awake room's leader now; `points` sets a player's points (`serial`, `points`); `artifact` gives a player an Artifact of Enchanted Origin (`serial`, optional `budget`); `reward` gives a player one of the Researcher's rewards (`serial`, `key`: jacks bag of tricks, serpents jawbone, jack in the box, shackled heart, title 1157649, title 1157651, title 1157650, sterling silver ring, talons of escaping or boots of escaping). GET /api/world shows it under sorcerersDungeon. 409 before Time of Legends or when it is not running or placed; 404 for a player not in the game.",
    params: {
      action: 'place, remove, room, leader, points, artifact or reward',
      index: "for room: 0 to 8, in the rooms' order",
      serial: 'for points, artifact and reward: the player, in the game',
      points: 'for points: 0 or more',
      budget:
        'optional, for artifact: the random item generator budget, 1 to 1450 (300 if not said)',
      key: "for reward: the reward's key",
    },
  },
  '/api/world/holiday-gifts': {
    area: 'world',
    summary:
      "Gives a player one of the holiday gifts now, whatever its setting, each from its era on: High Seas' of 2014 (Publish 88: a gift box in the bank of a marble fireplace, a grinder, a steam powered beverage maker and a power scroll book); Time of Legends' tokens of 2015 (Publish 91: a chocolate nutcracker or runic atlas recipe), 2016 (Publish 95: a box of grass, snow or sand tiles) and 2017 (Publish 98.2: the Holiday Bells, Holiday Ribbon, Candy Cane, Firefly Garland or Jewelry Box); and Endless Journey's of 2018 (Publish 103: a wreath, a candlelit holiday sign or a recipe book) and 2019 (Publish 107: holiday wall art, a dove cage or a jolly holiday tree). A token, used from the pack, chooses its gift, which comes in a holiday gift box with a gingerbread cookie (and from 2018 a poinsettia; 2018's also the Town Cryer's special edition). Each is otherwise given once to every character thirty days old entering the game while its setting (`enabled` for 2014, on or off; `gift2015` to `gift2019`, off, on or in season, with `gift2015Starts`/`gift2015Days` and so on) gives it. GET /api/world shows them under holidayGifts, a character's under holidayGifts too (the years they have had). 409 before its era or when their pack and bank are full; 404 for a player not in the game.",
    params: {
      year: '2014 to 2019',
      serial: 'the player, in the game',
    },
  },
  '/api/world/anniversary-gifts': {
    area: 'world',
    summary:
      "Gives a player one of the anniversary gifts now, whatever its setting, each from its era on: Mondain's Legacy's 9th (Publish 43: a gift box of a crystal or shadow furniture deed) and 10th (Publish 47: a gift box of two Heritage Tokens and a fireworks wand), Stygian Abyss's 12th (Publish 61: a ticket for a Codex of Virtue, a silver sapling, an Ultima Banner or a mailbox, in a bag with the 12th anniversary cake), High Seas' 13th and 14th (Publishes 68.3 and 72: a ticket for the white leather dye tub, a grandfather clock, a display case or a planter), 15th (Publish 78: the harpsichord and a roll, three muffins, the cake of ten slices and a Heritage Token), 16th (Publish 83: the silver serving tray and the plant deed) and 17th (Publish 86: the marble bar, the bar sign and an engraved broadsword); and Time of Legends' (the 18th, Publish 90: a bag of a vase recipe, the plate, the enchanted timepiece and a card; the 19th, Publish 94, and the 20th, Publish 98.1: a bag with a gift token); and Endless Journey's 21st (Publish 101: a backpack with a gift token for a brass orrery or a telescope with Willebrord's primer, and a card), 22nd, 23rd and 24th (Publishes 106, 109 and 111: a bag with a gift token for copper, silver plated or opal gifts, and a card). Each is otherwise given once to every character thirty days old entering the game while its setting (`ninth`, `tenth`, `twelfth` to `seventeenth`, `eighteenth`, `nineteenth`, `twentieth`, `twentyFirst` to `twentyFourth` of the anniversary-gifts script: off, on, or in season, each its own season as its publish gave it) gives it. GET /api/world shows them under anniversaryGifts, each with its `since`. 409 before its era or when their pack and bank are full; 404 for a player not in the game.",
    params: {
      year: '9, 10, or 12 to 24',
      serial: 'the player, in the game',
    },
  },
  '/api/world/kotl-city': {
    area: 'world',
    summary:
      "From Time of Legends on: the Treasures of Kotl City (Publish 94). The city (its ways in, the circuit and the Time Room's door, the Wheels of Time and the rock barrier, the energy tiles, the eight docking stations, the hidden regal chests, the automaton statues and Hal the Researcher) stands by itself where Ter Mur is open. Whether the event runs (Artifacts of the Kotl from the city's creatures, and Hal taking them) is the kotl-city script's `running` setting (off, on, or in season, from its `seasonStarts`, 10-01, for its `seasonDays`, 60); Hal's rewards are claimed whenever. `place` lays the city now; `remove` takes it away; `reset` sets it as it first was (the door sealed, the barrier up, the stations spent, the chests laid and hidden); `simulate` begins the battle simulation and `end` ends it; `points` sets a player's points (`serial`, `points`); `artifact` gives a player an Artifact of the Kotl (`serial`, optional `budget`); `reward` gives a player one of Hal's rewards (`serial`, `key`: skeletal hangman, kotl sacrificial altar, blackrock moonstone, recipe 170, recipe 457, recipe 458, automaton actuator, title 1156987, title 1156986, title 1156985, urali banner, barrab banner, sakkhra banner, barako banner, kurak banner, jukari banner, katalkotls ring, talons of escaping or boots of escaping). GET /api/world shows it under kotlCity, and the automatons under kotlAutomatons. 409 before Time of Legends; 404 for a player not in the game.",
    params: {
      action: 'place, remove, reset, simulate, end, points, artifact or reward',
      serial: 'for points, artifact and reward: the player, in the game',
      points: 'for points: 0 or more',
      budget:
        'optional, for artifact: the random item generator budget, 1 to 1450 (300 if not said)',
      key: "for reward: the reward's key",
    },
  },
  '/api/world/shadowguard': {
    area: 'world',
    summary:
      "From Time of Legends on: raise Shadowguard on Ter Mur (the lobby's enchanting crystal ball where its encounters are chosen, its two pairs of red metal doors and its ankh, and the four rooftops' centrepieces); with remove, take it away, ending every encounter. The towers' rooms are laid as each encounter is prepared. The answer's made is how many things were placed, and already is true where it stood already. GET /api/world shows it under shadowguard. 409 before Time of Legends.",
    params: { remove: 'optional: true to take it away' },
  },
  '/api/world/shadowguard/reset': {
    area: 'world',
    summary:
      "End a Shadowguard instance's encounter at once, as when it is bested or fails: what it called up and laid down is gone, everyone in it is put out by the lobby's ankh with the bodies of players, and the instance is offered to the first party queued for it.",
    params: { instance: 'the instance, 1 to 17 (14 to 17 the rooftops)' },
  },
  '/api/world/shadowguard/progress': {
    area: 'world',
    summary:
      "Give a character in the game Shadowguard's towers as bested (all five lets them try the Roof), or take them away. Besting the Roof takes them away of itself.",
    params: {
      serial: 'the character',
      towers:
        'optional: all (if not said), none, or a list of bar, orchard, armory, fountain and belfry',
    },
  },
  '/api/world/eodon': {
    area: 'world',
    summary:
      "From Time of Legends on: lay the Valley of Eodon's twenty-three macaw nests on Ter Mur where none lies (each with its foil sheet); with remove, take them away. The answer's made is how many were laid, and already is true where they lay. GET /api/world shows them under eodon. 409 before Time of Legends.",
    params: { remove: 'optional: true to take them away' },
  },
  '/api/world/valley-of-one': {
    area: 'world',
    summary:
      "From Time of Legends on (Publish 92): the Valley of One. `place` lays its dragon turtle nests and tiger cub enclosures (each enclosure with its cub) where the spawns' Vof1 points keep them and none lies; `remove` takes them away, with their poachers, hatchlings and cubs; `lava` lets the Great Volcano's lava flow now. The answer's made is how many were laid, and already is true where they lay. GET /api/world shows them under valleyOfOne. 409 before Time of Legends.",
    params: { action: 'place, remove or lava' },
  },
  '/api/world/myrmidex-threat': {
    area: 'world',
    summary:
      "From Time of Legends on (Publish 93): the Myrmidex Threat. `place` lays its two allegiance idols, the pits' banners and lantern posts, the ways into the pits (by side), the Queen's lair (for one on Insecticide and Regicide) and out of the Kotl antechamber, the Idol of Zipactriotl, the antechamber's eight stasis chambers with their activators and generators, and the spawners of the Myrmidex Queen and the quest givers; `remove` takes it all away, the field cleared. `battle-on` and `battle-off` turn the pits' battle on or off (off clears the field); `wave-myrmidex` and `wave-eodonians` send a side's wave now, where it has fewer than two out; `wake` lights the chambers and wakes Zipactriotl; `dark` puts them out. The answer's made is how many things were laid, and already is true where they lay. GET /api/world shows it under myrmidexThreat. 409 before Time of Legends.",
    params: {
      action: 'place, remove, battle-on, battle-off, wave-myrmidex, wave-eodonians, wake or dark',
    },
  },
  '/api/world/time-for-legends': {
    area: 'world',
    summary:
      "From Time of Legends on: draws Hawkwind's foe of the day anew for A Time For Legends (one of the champions, the peerless and the Dragon Turtle, for a day). GET /api/world shows it under timeForLegends. 409 before Time of Legends.",
    params: {},
  },
  '/api/world/heritage-items': {
    area: 'world',
    summary:
      "From Mondain's Legacy on: give a player a Heritage Token (`serial`), which they use from the pack to choose one of the sixty-seven heritage items (the 7th and 8th anniversaries' arms and treasures, the Talismans of the Fey, the Quiver of Infinity, the Ossian Grimoire and the house decorations: the heritage-items script). Events heritage-items.redeemed (the character, `choice`, `kinds`) and heritage-items.placed (`deed`, `house`). GET /api/world shows the collection under heritageItems (`choices`, `redeemed`, `placed`, `roses`). 409 before Mondain's Legacy or with their pack full; 404 for a player not in the game.",
    params: { serial: 'the player, in the game' },
  },
  '/api/world/dish-best-served-cold': {
    area: 'world',
    summary:
      'From High Seas on (Publish 69): Salis the Ophidian Cook, who gives "A Dish Best Served Cold" (the blackrock stew\'s recipe scroll) in the Lost Lands\' temple on Felucca and Trammel. `place` puts her spawners there (as the world does by itself once it is of High Seas); `remove` takes them away, and her with them, until `place` is asked again (kept over restarts; the world puts her back by itself only where staff never took her away). Events dish-best-served-cold.placed and .removed (`spawners`). GET /api/world shows whether they stand under dishBestServedCold. 409 before High Seas.',
    params: { action: 'place or remove' },
  },
  '/api/world/books-of-lore': {
    area: 'world',
    summary:
      "From Endless Journey on: give a player (`serial`) a page of lore of a story (`story`, by its key: sherry the mouse; `page`), or with `all` every page of it, or with `book` a Book of Lore to put them in (the books-of-lore script: the pages came from the game masters' events). Events books-of-lore.given (the character, `story`, `pages` or `book`) and books-of-lore.page (a page put in a book: the character, `book`, `story`, `page`). GET /api/world shows them under booksOfLore (`stories`, each `key`, `name` and `pages`; `given`). 409 before Endless Journey, for no such story or page, or with their pack full; 404 for a player not in the game.",
    params: {
      serial: 'the player, in the game',
      story: 'the story: sherry the mouse',
      page: 'optional: its page',
      all: 'optional: true for every page',
      book: 'optional: true for a Book of Lore',
    },
  },
  '/api/world/reward-addons': {
    area: 'world',
    summary:
      "From Mondain's Legacy on: fill a placed veteran's house add-on (`serial`, its first piece's, as GET /api/world's rewardAddons lists it; `action` fill): a tree stump's, mining cart's, sheep statue's or rug's store to its most, a craft station's charges to 5,000, a decorative cannon's to 15, a gadgetry table ready to build a golem now. 404 for none of that serial or one with nothing to fill; 409 before Mondain's Legacy.",
    params: { serial: "the add-on's first piece", action: 'fill' },
  },
  '/api/world/auction-safes': {
    area: 'world',
    summary:
      "From Time of Legends on: end an auction safe's running auction now (`end`, the safe's serial, as GET /api/world's auctionSafes lists it), as its time running out would: the seller paid and the winner given three days to claim it, or with no bids the item left on show (event auction-safe.ended). 404 for no such safe; 409 for one with no auction running, or before Time of Legends.",
    params: { end: "the safe's serial" },
  },
  '/api/world/house-collapse': {
    area: 'world',
    summary:
      "From Endless Journey (Publish 108): take a fallen house's fence down now (`open`, the site's id, as GET /api/world's houseCollapse lists it), its barrels then open to be broken by unarmed players. 404 for no such fenced site; 409 before Endless Journey.",
    params: { open: "the site's id" },
  },
  '/api/world/fishmongers': {
    area: 'world',
    summary:
      "From High Seas on: place a fishmonger at each port's docks (Britain, Trinsic, Moonglow, Skara Brae, Vesper, Jhelom, Papua and the Sea Market) on Felucca and Trammel, as spawners where none stands; with remove, take those spawners away. The answer's made is how many were placed, and already is true where they stood. 409 before High Seas.",
    params: { remove: 'optional: true to take them away' },
  },
  '/api/world/collections': {
    area: 'world',
    summary:
      "From Mondain's Legacy on: set a Community Collection's points on a facet; its tier follows, up or down, with what stands in the world at each tier (event collections.tier). 409 before.",
    params: {
      collection:
        'its key, as GET /v1/world lists them under collections ("vesper museum", "moonglow zoo", "mace and blade")',
      map: '0 for Felucca, 1 for Trammel',
      points: 'the points, from 0',
    },
  },
  '/api/world/collections/place': {
    area: 'world',
    summary:
      "From Mondain's Legacy on: place Sam, who keeps the Britain Library's Britannia's Waters section and whom the world's spawns leave out, as a spawner on Felucca and Trammel where none stands; with remove, take those spawners away. The answer's made is how many were placed (0 for none), and already is true where he stood already.",
    params: { remove: 'optional: true to take them away' },
  },
  '/api/characters/collection-points': {
    area: 'characters',
    summary:
      "From Mondain's Legacy on: set a character's own points for a Community Collection, which they spend on its rewards. Online or not. 409 before.",
    params: {
      serial: 'the character serial',
      collection: "the collection's key",
      points: 'the points, from 0',
    },
  },
  '/api/characters/collection-title': {
    area: 'characters',
    summary:
      "From Mondain's Legacy on: give a character one of the Community Collections' reward titles, take one away (remove), or choose the one they show (show; title null for none), as their own menu's Change Title does. Online or not. 409 before.",
    params: {
      serial: 'the character serial',
      title:
        "the title, by the client's number (1073235 Vesper Museum Contributor), as GET /v1/character lists them under collections.all; null with show for none",
      remove: 'optional: true to take it away',
      show: 'optional: true to make it the one they show',
    },
  },
  '/api/characters/talisman': {
    area: 'characters',
    summary:
      "Give a character in the game a random talisman, as loot and quest rewards make them, in their pack. From Mondain's Legacy on (409 before).",
    params: { serial: 'the character serial' },
  },
  '/api/items/talisman': {
    area: 'items',
    summary:
      'Recharge a talisman at once: no time left to wait, and all its charges back (400 for what is not a talisman).',
    params: { serial: 'the item serial', recharge: 'true' },
  },
  '/api/chat/create': {
    area: 'players',
    summary:
      'Open a channel in the chat window, which stays even when nobody is in it unless always is false.',
    params: {
      name: 'up to 40 characters',
      always: 'optional: false for one that goes when its last user leaves',
    },
  },
  '/api/chat/remove': {
    area: 'players',
    summary:
      'Take a channel of the chat window away, its users put out of it first. The four that are always there (Help, General, Trade, Looking For Group) cannot be.',
    params: { name: 'the channel' },
  },
  '/api/chat/kick': {
    area: 'players',
    summary: 'Put a character out of the chat: out of their channel, and their chat window closed.',
    params: { serial: 'the character serial' },
  },
  '/api/characters/profile': {
    area: 'characters',
    summary:
      "Change a character's paperdoll profile: its words (empty clears it), or whether it is locked against its owner writing in it. Only what is named changes.",
    params: {
      serial: 'the character serial',
      text: 'optional: up to 511 characters',
      locked: 'optional: true or false',
    },
  },
  '/api/creatures/rename': {
    area: 'world',
    summary: 'Give a creature in the game a new name; a pet keeps it.',
    params: { creature: "the creature's serial", name: 'up to 30 characters' },
  },
  '/api/players/message': {
    area: 'players',
    summary: 'Send a system message to one player.',
    params: { serial: 'the character serial', text: 'up to 200 characters' },
  },
  '/api/characters/move': {
    area: 'characters',
    summary: 'Move a character, online or not, to a spot on any map the world has open.',
    params: {
      serial: 'the character serial',
      ...spot,
      z: 'optional: the height to stand at, which picks the floor where a spot has more than one (a named place from /api/places gives it); without it, or where nobody has room at that height, the ground there',
    },
  },
  '/api/characters/pardon': {
    area: 'characters',
    summary: "Clear a character's murder counts and criminal flag.",
    params: { serial: 'the character serial' },
  },
  '/api/characters/resurrect': {
    area: 'characters',
    summary: 'Bring a dead character back to life.',
    params: { serial: 'the character serial' },
  },
  '/api/characters/heal': {
    area: 'characters',
    summary: 'Restore a living character to full health, stamina and mana.',
    params: { serial: 'the character serial' },
  },
  '/api/characters/cure': {
    area: 'characters',
    summary: 'Free a character who is in the game of poison, paralysis and curses.',
    params: { serial: 'the character serial' },
  },
  '/api/characters/jail': {
    area: 'characters',
    summary:
      'Send a character who is in the game to jail, where they cannot cast, fight or use skills; with release, let them go back to where they were taken from.',
    params: {
      serial: 'the character serial',
      release: 'optional: true to let them go',
      reason: 'optional: why, kept in their account history',
    },
  },
  '/api/characters/warn': {
    area: 'characters',
    summary:
      "Warn a player, as [warn does: they are shown a window with the warning and told it in red, or as they next log in if they are not in the game. It is written on their account's history and counted (staff.warned).",
    params: {
      serial: 'the character serial',
      reason: 'what the warning is for, at most 300 letters',
    },
  },
  '/api/characters/freeze': {
    area: 'characters',
    summary:
      'Hold a character who is in the game where they stand, as [freeze does: they cannot step or cast until unfrozen. Not saved, as in ServUO.',
    params: {
      serial: 'the character serial',
      frozen: 'optional: false to let them go',
      reason: 'optional: why, kept in their account history',
    },
  },
  '/api/characters/blessed': {
    area: 'characters',
    summary:
      'Bless a character, as [blessed does, in or out of the game: nothing can harm them and they can harm nothing, and their name shows yellow. Saved with them (staff.blessed, staff.unblessed).',
    params: {
      serial: 'the character serial',
      blessed: 'optional: false to take it away',
    },
  },
  '/api/characters/land': {
    area: 'characters',
    summary:
      'From Stygian Abyss on: bring a gargoyle who is flying down where they are, as their own landing does (flying.landed with why staff). Refused over a flight path, where nobody could stand.',
    params: { serial: 'the character serial' },
  },
  '/api/characters/virtues': {
    area: 'characters',
    summary:
      "Set a character's points in a virtue (humility, sacrifice, compassion, spirituality, valor, honor, justice or honesty), in or out of the game (virtues.changed with why staff): from 4,000 a Seeker, from 10,000 a Follower, a Knight at the most (20,000 for Honor, 22,000 for Sacrifice, 21,000 for the rest).",
    params: {
      serial: 'the character serial',
      virtue: 'the virtue',
      points: 'a whole number from 0 to 22000',
    },
  },
  '/api/characters/loyalty': {
    area: 'characters',
    summary:
      "From Stygian Abyss on: set a character's loyalty to the Gargoyle Queen, in or out of the game (queens-loyalty.changed with why staff). Below 0 is an Enemy, to 1,999 a Friend, to 9,999 a Citizen, and from 10,000 a Noble, who may build on Ter Mur.",
    params: { serial: 'the character serial', points: 'a number from -15000 to 15000' },
  },
  '/api/characters/vvv': {
    area: 'characters',
    summary:
      "From High Seas on: set a character's Vice vs Virtue silver (0 to 10,000), in or out of the game, or join them (action join, in the game: they must be in a guild and not young; vvv.joined), begin their three days of quitting (resign; vvv.resigning) or put them out at once (kick; vvv.left).",
    params: {
      serial: 'the character',
      silver: 'their silver, 0 to 10,000',
      action: '"join", "resign" or "kick", in place of silver',
    },
  },
  '/api/characters/cleanup': {
    area: 'characters',
    summary:
      "From High Seas on: set a character's Clean Up Britannia points, in or out of the game (cleanup.points with why staff). Points are earned by throwing things in trash barrels and spent on the Cleanup Officers' rewards.",
    params: { serial: 'the character serial', points: 'a number, 0 or more (kept to a hundredth)' },
  },
  '/api/characters/dungeon-points': {
    area: 'characters',
    summary:
      "From High Seas on: set a character's points of a revamped dungeon, in or out of the game: Shame's (spent on its Guardian's Altars) or the Void Pool's (spent with Vela). Told as shame.points or void-pool.points with why staff. 409 before High Seas.",
    params: {
      serial: 'the character serial',
      dungeon: 'shame or void-pool',
      points: 'a whole number from 0 to 1000000',
    },
  },
  '/api/characters/city-loyalty': {
    area: 'characters',
    summary:
      "From High Seas on: set a character's love, hate or neutrality in a loyalty city, in or out of the game (city-loyalty.rating with why staff); or, in the game, make them a citizen of a city or of none, without the week's wait (citizen); or give up the trade order they carry, its goods back in their pack (cancelOrder).",
    params: {
      serial: 'the character serial',
      city: 'the city, for love, hate or neutrality',
      love: 'optional: 0 to 10,000,000',
      hate: 'optional: 0 to 10,000,000',
      neutrality: 'optional: 0 to 10,000,000',
      citizen: 'optional: a city, or null for none',
      cancelOrder: 'optional: true',
    },
  },
  '/api/characters/sacred-quest': {
    area: 'characters',
    summary:
      'From Stygian Abyss on: say whether a character has done the Sacred Quest, in or out of the game: done, they may pass the guardians into the Stygian Abyss (sacred-quest.completed with why staff); not, they must do it at the Shrine of Singularity.',
    params: { serial: 'the character serial', done: 'true or false' },
  },
  '/api/characters/squelch': {
    area: 'characters',
    summary:
      'Stop a character talking to others, as [squelch does, or let them again: aloud, to their guild or alliance, to their party, in the chat window and on bulletin boards. It is saved with them.',
    params: {
      serial: 'the character serial',
      squelched: 'optional: false to let them speak',
      reason: 'optional: why, kept in their account history',
    },
  },
  '/api/characters/kill': {
    area: 'characters',
    summary: 'Kill a character who is in the game, as [kill does.',
    params: { serial: 'the character serial' },
  },
  '/api/characters/hide': {
    area: 'characters',
    summary: 'Hide a character who is in the game, as the Hiding skill would.',
    params: { serial: 'the character serial' },
  },
  '/api/characters/undisguise': {
    area: 'characters',
    summary:
      "End a disguise on a character who is in the game: Incognito, Polymorph, or a disguise kit's (whose hair and beard are given back; event disguises.ended).",
    params: { serial: 'the character serial' },
  },
  '/api/pets/give': {
    area: 'characters',
    summary:
      "Make a creature that is in the game a character's pet, as if they had tamed it: it obeys them, and is saved. The character need not be in the game.",
    params: { serial: 'the character serial', creature: "the creature's serial" },
  },
  '/api/pets/release': {
    area: 'characters',
    summary:
      'Free a pet from its master, to be its own again; something summoned is sent back where it came from.',
    params: { creature: "the creature's serial" },
  },
  '/api/pets/training': {
    area: 'characters',
    summary:
      "From Time of Legends on (Publish 97): a pet's animal training. `ready` begins it if need be and fills its progress (it may then be trained from its Animal Lore window); `points` sets its training points; `end` ends its training with its points unspent; `power-hour` begins its Power Hour now. GET /api/character shows each pet's `training`, and GET /api/world the pets in training under petTraining. 400 for a creature that is no pet; 409 before Time of Legends, or where it cannot be done now (a pet whose kind cannot be trained, or that takes its most slots).",
    params: {
      creature: "the pet's serial",
      action: 'ready, points, end or power-hour',
      points: 'for points: how many',
    },
  },
  '/api/characters/reveal': {
    area: 'characters',
    summary: 'Bring a hidden character back into sight.',
    params: { serial: 'the character serial' },
  },
  '/api/characters/stats': {
    area: 'characters',
    summary: 'Set strength, dexterity and intelligence. Only what is named changes.',
    params: {
      serial: 'the character serial',
      str: 'optional, 10 to 125',
      dex: 'optional, 10 to 125',
      int: 'optional, 10 to 125',
    },
  },
  '/api/characters/standing': {
    area: 'characters',
    summary:
      'Set fame, karma and, from Age of Shadows on, tithing points. Only what is named changes.',
    params: {
      serial: 'the character serial',
      fame: 'optional, 0 to 32000',
      karma: 'optional, -32000 to 32000',
      tithing: 'optional, from Age of Shadows on: 0 to 1000000',
    },
  },
  '/api/characters/look-back': {
    area: 'characters',
    summary:
      "What a character wore and carried, had in their bank and kept in their houses at a minute the change journal keeps (the newest at or before `at`): `moment`, the `character` as then (`name`, where they stood), `items` (worn and carried), `bank` (their bank box, or null) and `houses` (each they owned: `serial`, `name`, `map`, `x`, `y`, and `items`, what was locked down or secure in it and its trash barrel). Each thing has its `serial`, `itemId`, `name`, `hue`, `amount`, `worn` (and `layer`) or its `x` and `y` in its container, `data`, its `contents`, and `now`: where it is now in words, or null if it is no longer in the world. Read off the game's thread. 409 where no backup can be carried forward to that minute.",
    params: { serial: 'the character serial', at: 'a time, such as 2026-12-04T15:42:00Z' },
  },
  '/api/characters/recreate': {
    area: 'characters',
    summary:
      'Make anew, with new serials, things a character had at a minute the change journal keeps, with what was in them, in their pack or bank (event items.recreated); what was in a house comes no longer locked down or secure. Anything still in the world is refused (409): move it back instead, or there would be two; inside one recreated, it is left where it is. Needs the "protected" scope.',
    params: {
      serial: 'the character serial',
      at: 'the time looked back at',
      items: 'the serials to make anew, 1 to 100, as look-back lists them',
      bank: 'optional: true for their bank box, rather than their pack',
    },
  },
  '/api/characters/skill': {
    area: 'characters',
    summary: 'Set one skill.',
    params: { serial: 'the character serial', skill: 'skill number, 0 to 57', points: '0 to 100' },
  },
  '/api/characters/delete': {
    area: 'characters',
    summary:
      'Delete a character with what they carry and wear. Their houses pass to another character of the account, or are condemned where they have co-owners, or are pulled down; their ships sink five minutes later; their pets are let go, and those stabled for them are gone; their vendors leave; a bazaar lease passes to another character of the account or ends. Needs the "protected" scope.',
    params: { serial: 'the character serial' },
  },
  '/api/spawners/create': {
    area: 'world',
    summary:
      'Place a spawner. The answer carries its id, which /spawners/delete takes. A `spec` can include several kinds and items by weight, a spawn group, delays, waves and stages, areas, hours, a trigger, and sleeping. Use the panel’s Spawners editor to configure these fields and `GET /v1/spawner?id=<id>` to read the resulting spec. A 400 response explains validation failures. It is given a file name (`spec.uid`) and `spec.source` "staff" where they are not said; 409 if another spawner has that file name.',
    params: {
      kind: 'creature name; may be left out where the spec has entries or a group',
      ...spot,
      z: 'optional: its height, where nothing need stand there (on water, a floor of a dungeon); where something stands if not said',
      count: '1 to 200: the most out at once, over all it makes',
      range: '0 to 300 tiles',
      respawnSeconds: "optional: 1 to 86400; the spec's most wait, or 300, if not said",
      spec: 'optional: the rest of what it is',
    },
  },
  '/api/spawners/update': {
    area: 'world',
    summary:
      "Change a spawner where it is, keeping its id: only what is given changes. A new creature, place or range makes its creatures again; fewer to keep alive takes the extra away; more, or a new respawn time, fills it from what stands. A treasure chest's or a crop's point (a string id) cannot be changed, only removed. The answer carries the spawner as it now is; the event spawner.changed says it, with how it was (`before`).",
    params: {
      id: 'the spawner id (a number)',
      kind: 'optional: creature name',
      map: 'optional, with x and y: the map to move it to (its own if not said)',
      x: 'optional, with y: where to move it',
      y: 'optional, with x: where to move it',
      z: 'optional: its height, where nothing need stand there',
      count: 'optional: 1 to 200',
      range: 'optional: 0 to 300 tiles',
      respawnSeconds: 'optional: 1 to 86400',
      spec: 'optional: its whole spec, replacing what it had (its file name and source kept unless said; its kind then sums up its entries or group unless said); null clears it',
    },
  },
  '/api/spawners/delete': {
    area: 'world',
    summary:
      "Remove a spawner and its creatures; or, by the string id of one of the world read's itemSpawners, a point's treasure chests of a level or a field's crop, with what stands of it.",
    params: { id: 'the spawner id (a number), or an itemSpawners id (a string)' },
  },
  '/api/spawners/respawn': {
    area: 'world',
    summary:
      'Empty a spawner and fill it again at once, its stages and cooldown begun afresh. The event spawner.respawned follows.',
    params: { id: 'the spawner id' },
  },
  '/api/spawners/bulk': {
    area: 'world',
    summary:
      'Do one thing to every spawner a filter takes: `on` or `off`, `respawn`, `delete` (only with a filter), `count` (scale how many by a factor, each entry\'s most with it, at least 1), `delay` (scale its waits and respawn time by a factor), `swap` (one creature kind for another, in its entries and its kind), `tag` or `untag`, `group` (make a spawn group, in place of their own entries; "" for their own again), `set-count` (how many to keep alive), `set-range` (how far they place) or `move` (by `dx` and `dy` tiles, and to another `map` if said; their rectangles with them, their height kept; refused, with nothing moved, where one would go off the map). The event spawners.bulk follows. The answer says how many the filter took (`matched`) and changed (`changed`), and lists up to 200 `changes`, each its `id`, `name`, and the fields `before` and `after` (after null for one deleted). With `preview`, nothing is done and the answer says what would be.',
    params: {
      filter:
        'optional: which spawners, a record of the fields GET /api/spawners takes (and `ids`, a list); every spawner if not said',
      action:
        'on, off, respawn, delete, count, delay, swap, tag, untag, group, set-count, set-range or move',
      value:
        'for count and delay a factor above 0, at most 100 (1.5); for swap { from, to } creature kinds; for tag and untag a word; for group a spawn group\'s name, or "" for none; for set-count 1 to 200; for set-range 0 to 300; for move { dx, dy, map } (dx and dy -10000 to 10000, map optional)',
      preview: 'optional: true to change nothing and say what would change',
    },
  },
  '/api/spawners/export': {
    area: 'world',
    summary:
      'The spawners a filter takes as a file to keep or carry to another shard: `file`, { format "uojs-spawners", version 1, `spawners` }, each its `uid`, `map`, `x`, `y`, `z`, `kind`, `count`, `range`, `respawnSeconds` and `spec`, without this shard\'s ids; and `groups`, the spawn groups those spawners use (each its `name`, `notes` and `entries`), where they use any. A spawner without a file name is given one first, which changes nothing it does.',
    params: {
      filter:
        'optional: which spawners, a record of the fields GET /api/spawners takes (and `ids`, a list); every spawner if not said',
    },
  },
  '/api/spawners/import': {
    area: 'world',
    summary:
      "Read a spawner file back (one /spawners/export made, here or on another shard): a spawner whose file name (`spec.uid`) is here already is changed to the file's, one that is not (or has none) is added; the same file read twice changes nothing. With `removeMissing`, spawners of that source or tag that are not in the file are removed. The file's spawn groups (`groups`) are read first: one the shard has not is made; one it has the same is left; one it has otherwise is a clash, which refuses the import (409, naming them) unless `groupClash` says to `keep` this shard's or `replace` it with the file's. The answer's `groups` says which were `made`, `replaced`, `kept`, the `same`, and the `clashes` (each its `name`, and the group `here` and in the `file`), and a dry run lists the clashes without refusing. The event spawners.imported follows. The answer counts what was `added`, `changed`, `unchanged` and `removed`, lists the `problems` (`at`, its place in the file from 0, or the spawn group's name in words, and the `problem`: those are left out, the rest read) and up to 500 `changes` (`what`: added, changed or removed, `uid`, `id`, `name`, and for a change the `fields`). With `dryRun`, nothing is done and the answer says what would be.",
    params: {
      file: 'the file, as /spawners/export gives it (or its JSON as words)',
      dryRun: 'optional: true to change nothing and say what would change',
      removeMissing:
        'optional: { source, tag } (either or both): spawners of these that are not in the file are removed',
      groupClash:
        "optional: keep or replace: what to do with a spawn group of the file that differs from this shard's (refused if one does and this is not said)",
    },
  },
  '/api/spawn-groups/save': {
    area: 'world',
    summary:
      "Make a spawn group, or change one of that name. Its entries are checked as a spawner's are (400 says what will not do). The spawners using a group that is changed make their creatures again from it; the event spawn-groups.saved says it.",
    params: {
      name: 'its name, up to 80 letters',
      notes: 'optional: words about it',
      entries:
        "a list of what it makes: { kind, item?, weight?, max?, hue?, name?, title?, pack?, stage?, args?, off? }, as a spec's entries",
    },
  },
  '/api/spawn-groups/delete': {
    area: 'world',
    summary:
      'Take a spawn group away: 404 if there is none, 409 (saying how many) while spawners use it. The event spawn-groups.removed says it.',
    params: { name: 'its name' },
  },
  '/api/creatures/spawn': {
    area: 'world',
    summary:
      'Spawn creatures once, not kept by a spawner. Like those placed in the game with [add or [spawn, they have no home to keep to and wander where they will, unless their kind keeps to a spot of its own. The answer gives their serials.',
    params: { kind: 'creature name', ...spot, count: '1 to 50' },
  },
  '/api/world/news': {
    area: 'world',
    summary:
      "Set news for the town criers to cry, every five minutes and to whoever asks: for every crier, or a town's; or take a piece away. The news is in GET /api/world.",
    params: {
      lines: 'the lines to cry, as a list or one line to a line of text',
      minutes: '1 to 525600: how long it is news',
      town: 'optional: the town whose criers cry it',
      remove: 'or the number of a piece of news, to take it away',
    },
  },
  '/api/world/player-vendors': {
    area: 'world',
    summary:
      'Take a player vendor or barkeeper away, by its number: its goods, and the gold it held for its owner, are left in a pack where it stood. The vendors are in GET /api/world (playerVendors).',
    params: { remove: 'the number of the vendor' },
  },
  '/api/guilds/manage': {
    area: 'world',
    summary:
      "Do something to a guild, as staff: disband it; rename it or change its abbreviation, charter or website; take a member out, set their rank (4 makes them leader; before Samurai Empire only that) or their title; end a war or a war's proposal with another guild, won by neither; or take it out of its alliance. One thing at a time.",
    params: {
      guild: 'the guild id, from GET /v1/guilds',
      disband: 'optional: true',
      name: 'optional: a new name',
      abbreviation: 'optional: a new abbreviation',
      charter: 'optional',
      website: 'optional',
      member: 'optional: a member serial, for remove, rank or title',
      remove: 'optional: true, with member',
      rank: 'optional: 0 to 4, with member',
      title: 'optional: with member; empty for none (from Samurai Empire on)',
      endWar: 'optional: the other guild id',
      leaveAlliance: 'optional: true (from Samurai Empire on)',
    },
  },
  '/api/guilds/show': {
    area: 'world',
    summary:
      "Open a guild's window in the game to the signed-in account's character, as ServUO's [GuildProps does for a game master: from Samurai Empire on, staff have the leader's say in every guild.",
    params: { guild: 'the guild id' },
    panelOnly: true,
  },
  '/api/world/champions': {
    area: 'world',
    summary:
      "Raise ServUO's champion spawns (altars, idols and their creatures) for the maps and era the world has (from Stygian Abyss also Ilhenir's in Bedlam, and on Felucca the Abyssal Infernal's in the Abyssal Lair and the Primeval Lich's in the Lands of the Lich, whose lever puzzle comes and goes with its spawn); with remove, take them away. The answer's made is how many things were placed (0 for none), and already is true where they stood already.",
    params: { remove: 'optional: true to take them away' },
  },
  '/api/world/factions': {
    area: 'world',
    summary:
      "Raise ServUO's factions on Felucca: each faction's stones and monoliths, each town's stone, monolith and sigil; what stands is left. With remove, take them away with the sigils, guards and faction shopkeepers. Until High Seas: from it there are none (Publish 86 ended them), and this is refused (409). The answer's made is how many things were placed (0 for none), and already is true where they stood already.",
    params: { remove: 'optional: true to take them away' },
  },
  '/api/world/quests': {
    area: 'world',
    summary:
      "Place the people and fittings of a quest ServUO does not place itself: from Age of Shadows Uzeraan's Turmoil in Haven (haven) or Dark Tides on Malas (dark-tides); from Samurai Empire Haochi's Trials (haochi) or Emino's Undertaking (emino) at the dojos on Malas, their things, the spawners of their people where none stands and of their trials' creatures; from Mondain's Legacy the Cloak of Humility (humility): spawners for Gareth and the seven humble citizens on Felucca and Trammel. With remove, take them away. The answer's made is how many things were placed (0 for none), and already is true where they stood already.",
    params: {
      quest: '"haven", "dark-tides", "haochi", "emino" or "humility"',
      remove: 'optional: true to take them away',
    },
  },
  '/api/characters/quest': {
    area: 'characters',
    summary:
      "End a character's quest, as cancelling it would; with forget, also let them take every quest again.",
    params: { serial: 'the character serial', forget: 'optional: true' },
  },
  '/api/characters/ml-quest': {
    area: 'characters',
    summary:
      "From Mondain's Legacy on: change one of a character's quests, in the game or not. start gives them the quest (one that makes things in the pack or sets an escort going only while they are in the game); complete meets every objective, its rewards collected from its giver; resign takes it away as resigning would; set sets one objective's progress (-1 fails it). GET /api/character's mlQuests lists the keys.",
    params: {
      serial: 'the character serial',
      quest: "the quest's key",
      action: 'start, complete, resign or set',
      objective: "for set: the objective's place in the quest's list, from 0",
      progress: 'for set: how far along it is, from -1 (failed) to its most',
    },
  },
  '/api/characters/ml-quest-tier': {
    area: 'characters',
    summary:
      "From Stygian Abyss on: say how many times a character has done one of the Royal City's tiered quests (Percolem's, Thepem's and Zosilem's), which opens its giver's later tiers (five of the first for the second, ten of the second for the third); 0 forgets it. GET /api/character's mlQuests gives `tiers` and `tieredQuests`.",
    params: {
      serial: 'the character serial',
      quest: "the tiered quest's key",
      done: 'how many times, 0 to 10000',
    },
  },
  '/api/characters/ml-quest-wait': {
    area: 'characters',
    summary:
      "From Mondain's Legacy on: forget that a character has done a quest (a chain's, under its first quest), so that it may be taken again at once; without quest, every one.",
    params: { serial: 'the character serial', quest: "optional: the quest's key" },
  },
  '/api/characters/ml-chain': {
    area: 'characters',
    summary:
      "From Mondain's Legacy on: with remove, forget a chain of quests a character has begun, so that they may begin it afresh; otherwise say the quest after its first at which it is taken up again (and the giver kind it is taken up from).",
    params: {
      serial: 'the character serial',
      chain: "the chain's key",
      remove: 'optional: true',
      quest: 'without remove: one of its quests after the first',
      giver: 'optional: the kind of giver it is taken up from',
    },
  },
  '/api/world/doom': {
    area: 'world',
    summary:
      "Raise ServUO's Dungeon Doom on Malas (from Age of Shadows): the Gauntlet's doors, pentagrams, healer and dealer, the Bell of the Dead, the lever puzzle and the guardian room; its stealable artifacts are laid with it. With remove, take it away. The answer's made is how many things were placed (0 for none), and already is true where they stood already. With an action: `stealables` lays the stealable artifacts missing now (Doom raised; 409 if not), `remove stealables` takes them away; from Time of Legends (Publish 96; 409 before) `reward` gives a player one of the Gauntlet's fifteen rewards now (`serial`, optional `pick`, 0 to 14 in the order of `doomRework.rewards`; 404 for a player not in the game), `vrulkax` places Vrulkax in the Royal City's crafting plaza (409 if Ter Mur is not open).",
    params: {
      remove: 'optional: true to take it away',
      action: 'optional: stealables, remove stealables, reward or vrulkax',
      serial: "with reward: the player's serial",
      pick: 'with reward, optional: which of the fifteen, 0 to 14',
    },
  },
  '/api/world/stealables': {
    area: 'world',
    summary:
      "From Age of Shadows: the dungeons' stealable artifacts of the era, each dungeon's from its own era (the Yomotsu Mines and the Fan Dancer's Dojo from Samurai Empire, Bedlam from Mondain's Legacy, the Abyss and the Underworld from Stygian Abyss, the BMV Ararat and Castle Blackthorn from High Seas, the Valley of Eodon from Time of Legends; Doom's come with Doom, `/api/world/doom`). `place` places them (all, or one `region`) and keeps them laid; `remove` takes them away; `lay` lays those missing now. 404 for a region not of the era; 409 to place Doom's.",
    params: {
      action: 'place, remove or lay',
      region:
        'optional: doom, yomotsu, fan dancer, bedlam, abyss, underworld, ararat, blackthorn or eodon',
    },
  },
  '/api/world/peerless': {
    area: 'world',
    summary:
      "Raise the peerless altars of Mondain's Legacy (from Mondain's Legacy): the altars of Bedlam, the Blighted Grove, the Citadel, the Palace of Paroxysmus, the Prism of Light (with its six pillars) and the Twisted Weald, on each facet their dungeon is on, the pads out of each master's room, the Palace's iron gate, and the Weald's blighted cotton and thorny briar. With remove, take them away, ending any encounter. The answer's made is how many things were placed (0 for none), and already is true where they stood already.",
    params: { remove: 'optional: true to take them away' },
  },
  '/api/world/peerless/reset': {
    area: 'world',
    summary:
      "End one peerless altar's encounter at once, as it ends when its time is up: its master (and its body) and helpers gone, everyone in its room put out, its master keys gone, its offering and owner forgotten. GET /api/world's peerless lists the altars.",
    params: {
      altar:
        'the altar, as its key and facet: bedlam:3, grove:1, citadel:3, palace:0, prism:1, weald:2',
      serial: 'or one of its things (its altar, a pillar, its gate or its pad), by serial',
    },
  },
  '/api/world/sa-peerless': {
    area: 'world',
    summary:
      "Raise Stygian Abyss's instanced lairs on Ter Mur (from Stygian Abyss): Medusa's and the Stygian Dragon's platforms, each with its four braziers for the keys and its three lights (one for each copy of the lair), the gates out of each copy, and a serpent's nest at each of the world's spawn points for one. With remove, take them away, freeing every copy. The answer's made is how many things were placed (0 for none), and already is true where they stood already.",
    params: { remove: 'optional: true to take them away' },
  },
  '/api/world/sa-peerless/reset': {
    area: 'world',
    summary:
      "Free one copy of an instanced lair at once, as when its time is up: its master and what it called up gone, everyone in it put out by the platform, and the next party queued offered it. GET /api/world's saPeerless lists the copies.",
    params: {
      lair: "the lair: 'medusa' or 'stygian dragon'",
      copy: 'which of its three copies, 1 to 3',
    },
  },
  '/api/world/treasure-map': {
    area: 'world',
    summary:
      "Put a treasure map of a level in a character's pack (they must be in the game), for a facet: before Stygian Abyss Felucca's or Trammel's, to one of the content's fixed spots; from it (Publish 67) any facet's, to a spot of its open country chosen afresh; from Endless Journey (Publish 105) of one of the five levels, leading to a profession's treasure, and on Ter Mur to the Valley of Eodon if asked. A youthful map (level 0) leads to Haven. 409 where no spot is found.",
    params: {
      serial: "the character's serial",
      level:
        "the level: 0 (youthful) to 6, 7 from High Seas; from Endless Journey 0 or 1 (Stash) to 5 (Trove), GET /api/world's treasureMaps.deepest",
      map: "optional: the facet's number (0 Felucca to 5 Ter Mur); where they stand if not said",
      package:
        "optional, from Endless Journey: whose treasure it leads to, 'artisan', 'assassin', 'mage', 'ranger' or 'warrior'; drawn if not said",
      eodon: 'optional, from Endless Journey: true for a Ter Mur map of the Valley of Eodon',
    },
  },
  '/api/world/tokuno-treasures': {
    area: 'world',
    summary:
      "Place the blockers about Ihara Soko in Zento (ServUO's 'treasures of tokuno.cfg'), for the Treasures of Tokuno, from Samurai Empire. With remove, take them away. Whether Tokuno's creatures give treasures is the treasures-of-tokuno script's setting. The answer's made is how many things were placed (0 for none), and already is true where they stood already.",
    params: { remove: 'optional: true to take them away' },
  },
  '/api/world/khaldun': {
    area: 'world',
    summary:
      "Place Khaldun's moving parts in Felucca: the walls, floors and steps of its hidden passage that change as someone comes near, the braziers and torches that light so, the great teleporter's glowing corners, the sounds heard on coming up to places, and its way in (the hidden switch that raises the stone over a lever, and the lever that raises the great door for five minutes); what stands already is left. With remove, take them away. The answer's made is how many things were placed (0 for none), and already is true where they stood already.",
    params: { remove: 'optional: true to take them away' },
  },
  '/api/world/ml-dungeons': {
    area: 'world',
    summary:
      "From Mondain's Legacy on: place the ways into its dungeons (the Prism of Light's, the Palace of Paroxysmus's, Blighted Grove's and its hollow tree's, the Twisted Weald's fairy ring, Bedlam's iron maiden, the Labyrinth's teleporters and the Citadel's crate on Tokuno) and the Citadel's secret walls and switches, from the content folder's decoration and spawns, for the maps the world has; what stands already is left. With remove, take them away. Whether each dungeon is open is the ml-dungeons script's setting. The answer's made is how many things were placed (0 for none), and already is true where they stood already.",
    params: { remove: 'optional: true to take them away' },
  },
  '/api/world/ter-mur': {
    area: 'world',
    summary:
      "From Stygian Abyss on, where Ter Mur is open: place one of Ter Mur's places the decoration does not: the Shrine of Singularity in the Holy City (shrine), the Tomb of Kings' levers, chambers, Serpent's Breath, bridge, guardians and Arisen (tomb), the Stygian Abyss's thirteen mini-champions (mini-champs), or the Underworld's secrets (underworld: the Tripartite Key's vine-covered secret rooms, fragments, secret walls and switches, the quest hints, Flint's barrels and logbook and the passage's goblin traps, the Maze of Death's compass, map and puzzle box, Navrey Night-Eyes' lair with her three stone ruins, and Sir Wilber's Puzzle Room and Experimental Room), or Sutek the Mage's workshop in the Stygian Abyss (workshop: Sutek and the fifty-five things of his tables, for his quest's clockwork recipe). With remove, take it away. The answer's made is how many things were placed (0 for none), and already is true where they stood already.",
    params: {
      part: '"shrine", "tomb", "mini-champs", "underworld" or "workshop"',
      remove: 'optional: true to take it away',
    },
  },
  '/api/world/city-loyalty': {
    area: 'world',
    summary:
      "From High Seas on, the loyalty cities for staff: place their stones, heralds, bulletin boards, guard captains, Ministers of Trade with their crates and posts, and Slim the Fence (place), or take them away (remove); and for one city: move its election on (election: start one now, close nominations for a week of voting, end it, or call it off; city-loyalty.election), seat a governor or empty the seat (governor; a new governor begins a new term, ending the titles the last gave), set its treasury (treasury), make or end its trade deal without its cost or week's wait (trade-deal), set its herald's announcement, cried for 48 hours (announce), or its bulletin board's news (news).",
    params: {
      action:
        '"place", "remove", "election", "governor", "treasury", "trade-deal", "announce" or "news"',
      city: 'the city: moonglow, britain, jhelom, yew, minoc, trinsic, skara brae, new magincia or vesper',
      serial: "optional: the city's stone, in place of city (the In game page's click)",
      stage: 'for election: "start", "voting", "end" or "cancel"',
      governor: 'for governor: a character serial, or null for none',
      gold: 'for treasury: the gold it holds, 0 to 2,000,000,000',
      deal: 'for trade-deal: the guild ("guild of arcane arts", "society of clothiers", "bardic collegium", "order of engineers", "guild of healers", "maritime guild", "merchants\' association", "mining cooperative", "league of rangers", "guild of assassins", "warriors\' guild"), or null',
      text: 'for announce: the words, or null; for news: the words of its part',
      part: 'for news: "headline" or "body"',
    },
  },
  '/api/world/vvv': {
    area: 'world',
    summary:
      "From High Seas on, Vice vs Virtue for staff: place the Silver Traders by the eight battle cities' banks on Felucca (place), take them away (remove), begin a battle now, in a city or one at random (start; vvv.battle), end the one being fought and give out its silver (end; vvv.ended), or set a city aside from battles (exempt) or let it be fought for again (include).",
    params: {
      action: '"place", "remove", "start", "end", "exempt" or "include"',
      city: 'for start, exempt and include: britain, jhelom, minoc, moonglow, ocllo, skara brae, trinsic or yew',
    },
  },
  '/api/world/cleanup': {
    area: 'world',
    summary:
      "From High Seas on, Clean Up Britannia for staff: place the Cleanup Officers by the towns' banks where none stand (place-officers), take them away (remove-officers; they come back on the next start unless the setting is off), or empty a trash barrel now, counting what is in it for whoever threw it away (empty); from Endless Journey, set what an account holds in the Britain Commons' points exchange (exchange; Publish 100, event cleanup.exchanged; 409 before). From Endless Journey the Britain officer of Trammel is placed in the Britain Commons with the Cleanup Point Exchange stone, which go with the officers.",
    params: {
      action: '"place-officers", "remove-officers", "empty" or "exchange"',
      serial: 'for empty: the trash barrel',
      account: 'for exchange: the account',
      points: 'for exchange: the points it holds in the exchange, from 0 up',
    },
  },
  '/api/world/new-magincia': {
    area: 'world',
    summary:
      "From High Seas on, New Magincia for staff: hold a housing plot's lottery draw now (draw), begin a plot's lottery again (restart: its tickets forgotten, not refunded, a spent writ kept as a memento), let a plot go to the usual rules of building (free), or end a bazaar stall's auction now (end-auction). Without map and plot (or stall), every one on both facets.",
    params: {
      action: '"draw", "restart", "free" or "end-auction"',
      map: 'optional: 0 (Felucca) or 1 (Trammel); needed to free a plot',
      plot: 'optional: a housing plot, "C-1" to "E-7"; needed to free one',
      stall: 'optional: a bazaar stall, "A-1" to "J-4"',
      serial:
        "optional: a plot's lottery stone or a stall's sign, in place of map and plot or stall",
    },
  },
  '/api/world/decoration': {
    area: 'world',
    summary:
      "Place ServUO's world decoration (signs, lights, furniture, doors, ankhs, books, dungeon traps, keyword and skill teleporters) for the maps and era the world has; what already stands is left. The answer says what was left out. With remove, take it all away again. The answer's made is how many things were placed (0 for none), and already is true where they stood already.",
    params: { remove: 'optional: true to take it away' },
  },
  '/api/world/spawns': {
    area: 'world',
    summary:
      "Raise spawners from the world's spawns (ServUO's spawn files in the content folder) for the maps and era the world has; points already raised are left. With remove, take them all away again. The answer's made is how many things were placed (0 for none), and already is true where they stood already.",
    params: { remove: 'optional: true to take them away' },
  },
  '/api/world/clear': {
    area: 'world',
    summary:
      "Remove creatures and loose items around a spot, leaving players, what serves a player, what stands in a house, and anything of a house or a player's. With serials, only those of them (an item with what it holds, a creature with what it wears and carries).",
    params: {
      ...spot,
      range: '0 to 30 tiles',
      serials: 'optional: a list of creature and item serials, the only ones to take away',
    },
  },
  '/api/items/create': {
    area: 'items',
    summary:
      "Make an item: in a character's pack or bank, in a container, or on the ground. The new serials are in the answer.",
    params: {
      itemId: 'item graphic, 1 to 65535',
      kind: "or a scripted item's kind (`kinds` of /items/search), in place of itemId: the item is made as its script makes it",
      amount: 'optional: a stack size up to 60000, or up to 20 separate items if it does not stack',
      hue: 'optional colour',
      character: 'a character serial, to put it in their pack',
      bank: 'optional with character: true for their bank box',
      container: 'or a container item serial',
      x: 'or a spot on the ground: tile X',
      y: 'tile Y',
      ...map,
      z: 'optional height on the ground; without it the item rests where someone could stand',
      fixed: 'optional on the ground: true makes it scenery that cannot be taken and never decays',
    },
  },
  '/api/items/delete': {
    area: 'items',
    summary:
      'Delete an item and anything inside it. Packs, bank boxes and the doors and signs of houses are refused.',
    params: {
      serial: 'the item serial',
      serials: 'or a list of up to 400 serials; ones already gone are passed over',
    },
  },
  '/api/items/lock': {
    area: 'items',
    summary:
      'Lock or unlock a chest (a box, a crate, a chest of wood or metal). With a strength it is a lock for keys and picks; without, one laid by magic, which any Unlock spell opens.',
    params: {
      serial: 'the item serial',
      locked: 'optional: false to unlock',
      strength: 'optional: 0 to 100',
    },
  },
  '/api/items/decorate': {
    area: 'items',
    summary:
      "From Third Dawn on: what a house's interior decorator does, for staff and wherever the thing lies on the ground: `turn` takes it to the next of the looks the game turned it through (a chair's four ways, a crate's two; an anniversary gift's looks; the pirate chest only shut), `up` and `down` raise or lower it a step, from the floor beneath it to fifteen above. In the game a house's owner or co-owner uses the decorator (an architect sells it, 10,001 gold) on what is locked down or secure in their house, a one-piece add-on, or a heritage decoration (turned its next way), and from Endless Journey it tells a thing's colour (Get Hue); each is told as house.decorated (the character, `house`, `thing`, `how`, `graphic`, `z`). 400 for another action; 409 for one that does not turn, cannot go higher or lower, or before Third Dawn.",
    params: {
      serial: 'the item serial',
      action: 'turn, up or down',
    },
  },
  '/api/items/trap': {
    area: 'items',
    summary: 'Lay a trap on a chest that harms whoever next opens it, or take one off.',
    params: { serial: 'the item serial', harm: '0 to 200; 0 takes the trap off' },
  },
  '/api/items/loot': {
    area: 'items',
    summary:
      "From High Seas: what the random item generator made of a thing, for staff. `generate` takes its magic away and makes it anew from a `budget` (1 to 1,450, taken as it is), with a `prefix` and `suffix` by name number (GET /v1/loot; 0 for none, left out for chance's), and `drawback` false for none; `clear` takes all its magic away; `drawback` gives it one (brittle, prized, antique, massive, unwieldy, cursed) in place of any, or `none`; `refine` sets a piece of armour's refinement (`refined`: { resistance: -5 to 5 }, five changes in all; {} clears it). Says what it is now. Events `loot-revamp.generated`, `armour-refinement.set`. 409 before High Seas.",
    params: {
      serial: 'the item serial',
      action: 'generate, clear, drawback or refine',
      budget: 'for generate: 1 to 1450',
      prefix: 'optional, for generate: a name, 1 to 12, or 0',
      suffix: 'optional, for generate: a name, 1 to 12, or 0',
      drawback:
        'for drawback: brittle, prized, antique, massive, unwieldy, cursed or none; for generate, false for none',
      refined: 'for refine: { physical, fire, cold, poison or energy: -5 to 5 }',
    },
  },
  '/api/items/properties': {
    area: 'items',
    summary:
      'From Age of Shadows on: change the magic of a weapon, armour, a shield, a jewel or clothing. Each named property or skill is set to its amount, 0 taking it off (but Mage Weapon, which at 0 is Mage Weapon -0 Skill, lowering no Magery, and is taken off with -1); the rest stay. Says what it has now.',
    params: {
      serial: 'the item serial',
      properties: 'optional: { key or name: amount }, see GET /v1/item-properties',
      skills: 'optional: { skill name: 0 to 25 }, five skills at most',
      resists:
        'optional: { physical, fire, cold, poison or energy: -30 to 30 }, added to what it already resists',
      slayer: 'optional, a weapon: a slayer by name, or "none"',
      damage:
        'optional, a weapon: { fire, cold, poison or energy: 0 to 100 }, its share of the harm, physical the rest',
    },
  },
  '/api/items/imbued': {
    area: 'items',
    summary:
      'From Stygian Abyss on: set how many times a thing has been imbued (imbuing.reset). Imbued, it says so in its tooltip, cannot be unravelled or made arcane, and teaches Imbuing only until twenty; 0 clears its mark. 409 before Stygian Abyss.',
    params: { serial: 'the item serial', times: 'a whole number from 0 to 1000' },
  },
  '/api/items/mend': {
    area: 'items',
    summary: 'Restore a worn weapon or piece of armour to the best condition it can still have.',
    params: { serial: 'the item serial' },
  },
  '/api/items/move': {
    area: 'items',
    summary:
      'Move an item lying on the ground: to a spot, or by a few tiles from where it is. Parts of houses are refused.',
    params: {
      serial: 'the item serial',
      x: 'either a spot: tile X',
      y: 'tile Y',
      z: 'optional height, -128 to 127',
      dx: 'or how far east (west if negative), up to 32',
      dy: 'how far south (north if negative)',
      dz: 'how far up (down if negative)',
    },
  },
  '/api/items/change': {
    area: 'items',
    summary:
      'Change an item lying on the ground: its graphic, its hue, or whether it is fixed in place as scenery.',
    params: {
      serial: 'the item serial',
      itemId: 'optional new graphic, 1 to 65535',
      hue: 'optional colour; 0 gives it back its own',
      fixed: 'optional: true makes it scenery, false makes it loose',
    },
  },
  '/api/items/copy': {
    area: 'items',
    summary:
      'Copy an item lying on the ground, beside or above itself. The serial of the copy is in the answer.',
    params: {
      serial: 'the item serial',
      dx: 'optional: how far east of the original',
      dy: 'how far south',
      dz: 'how far up',
    },
  },
  '/api/items/fill': {
    area: 'items',
    summary:
      'Lay one item on every tile of a rectangle, up to 400 tiles: a floor, a lawn, a wall. The new serials are in the answer.',
    params: {
      itemId: 'item graphic, 1 to 65535',
      ...map,
      hue: 'optional colour',
      x: 'one corner: tile X',
      y: 'tile Y',
      x2: 'the opposite corner: tile X',
      y2: 'tile Y',
      z: 'optional height to lay them all at; without it each rests where someone could stand',
      fixed: 'optional: true makes them scenery',
    },
  },
  '/api/designs/capture': {
    area: 'items',
    summary:
      "Capture a rectangle of the world as a design, to stamp down elsewhere: the things lying there (not in anything, not of a house or ship, not a corpse, not a scripted thing that is more than its graphic) and, if asked, the map's own statics, which are stamped as scenery. Each piece is kept by where it lies from the origin (the first corner, at the lowest piece's height, unless said). At most 128 by 128 tiles and 2000 pieces. With `preview` nothing is saved: the answer says how many `pieces`, `items` and `statics` would be taken, what was `skipped` (`scripted`, `houses`, `outside` the heights), the `width`, `height` and `origin`, and whether it `fits`. 409 for a name already taken, unless `replace`.",
    params: {
      name: 'the name to save it under (1 to 40 letters, numbers, spaces, hyphens or apostrophes); not needed with `preview`',
      ...map,
      x: 'one corner: tile X',
      y: 'tile Y',
      x2: 'the opposite corner: tile X',
      y2: 'tile Y',
      low: 'optional lowest height to take, -128 to 127',
      high: 'optional highest height to take',
      items: 'optional: false leaves out the things lying there',
      statics: "optional: true takes the map's own statics too",
      originX: 'optional origin: tile X',
      originY: 'tile Y',
      originZ: 'optional height of the origin; the lowest piece if not said',
      remove:
        'optional: true removes the things taken from where they lay, moving rather than copying',
      replace: 'optional: true replaces a design of that name',
      preview: 'optional: true only counts what would be taken',
    },
  },
  '/api/designs/save': {
    area: 'items',
    summary:
      "Make a design from its pieces, change one's pieces, or rename one (`renamedFrom`, refused onto a name another design has).",
    params: {
      name: 'its name',
      renamedFrom: 'optional: the name it had, to rename it',
      pieces:
        'optional with `renamedFrom`: up to 2000 pieces, each `dx`, `dy` (within 128), `dz` (within 255), `itemId`, `hue`, optional `name` and `fixed`',
    },
  },
  '/api/designs/delete': {
    area: 'items',
    summary: 'Delete a design. What was stamped from it stays.',
    params: { name: 'the design' },
  },
  '/api/designs/stamp': {
    area: 'items',
    summary:
      'Stamp a design down: every piece laid from the spot as it lay from its origin, or none. 409 when a piece would be off the map or outside the heights -128 to 127. The answer has the stamp `id`, the height used (`z`) and the new `serials`; the stamp is remembered (the last 100), to be taken back with /designs/unstamp.',
    params: {
      name: 'the design',
      ...map,
      x: 'the spot: tile X',
      y: 'tile Y',
      z: 'optional height; where someone could stand there, or the ground, if not said',
    },
  },
  '/api/designs/unstamp': {
    area: 'items',
    summary:
      'Take a stamp back: what it laid that still lies on the ground is removed (`removed`); what a player picked up since stays theirs (`gone`). Without `id`, your own last stamp.',
    params: { id: 'optional: the stamp, by number, as /stamps lists them' },
  },
  '/api/houses/demolish': {
    area: 'world',
    summary:
      "Pull a house down as its owner's demolish would (lockdowns left loose, add-ons as deeds, the moving crate below the sign), or sink a ship. 409, with why, while it has contract vendors, an auction or a guildstone.",
    params: { serial: 'the house serial' },
  },
  '/api/houses/owner': {
    area: 'world',
    summary:
      'Give a house to another character: by serial (`owner`), or by name (`character`) where only one character has that name (409 where several do).',
    params: {
      serial: 'the house serial',
      owner: "the new owner's character serial",
      character: 'instead of owner: the character name, if no other character shares it',
    },
  },
  '/api/webhooks/create': {
    area: 'events',
    summary:
      'Register an address to be sent events. Needs the "protected" scope. The signing secret is in the answer, once. On a shard a host runs for a customer, an address of the server\'s own machine or network is refused.',
    params: { url: 'http or https address', types: 'array of event types, such as ["player.*"]' },
  },
  '/api/webhooks/delete': {
    area: 'events',
    summary: 'Remove a webhook.',
    params: { id: 'the webhook id' },
  },
  '/api/webhooks/enable': {
    area: 'events',
    summary: 'Switch a webhook back on after it was switched off for failing.',
    params: { id: 'the webhook id' },
  },
  '/api/webhooks/test': {
    area: 'events',
    summary: 'Send a test delivery to a webhook now.',
    params: { id: 'the webhook id' },
  },
  '/api/onboarding/client': {
    area: 'settings',
    summary:
      'Look at a folder as the UO client folder for an era: what it has, and what is missing (from Time of Legends whether its Ter Mur has the Valley of Eodon, `eodon`; from Endless Journey whether its Trammel has Britain Commons, `britainCommons`, and its multis the contest castles and keeps, `contestHouses`).',
    panelOnly: true,
  },
  '/api/onboarding/step': {
    area: 'settings',
    summary:
      'Record a page of the first setup as done, something raised from it, or the setup as done.',
    panelOnly: true,
  },
  '/api/server/restart': {
    area: 'server',
    summary:
      'Save and restart the server: now, or after a countdown of `inSeconds` that warns the players in the game, as /server/shutdown does (a `reason` too; event server.restart-scheduled). A shard of its own restarts in its process; one a login service runs is started again by the service as a new process, on the files as they are now. 409 while another is counting down. Needs the "protected" scope.',
    params: {
      inSeconds: 'optional: seconds until it restarts, 0 (now, the default) to 86400',
      reason: 'optional: a few words for the players, such as "Daily restart"',
    },
  },
  '/api/effects/play': {
    area: 'world',
    summary:
      'Plays an effect in the world, as everyone near enough sees it: where your own character stands, facing their way, or `at` someone or something (a serial, followed by what plays on them) or a spot (`x`, `y`, and `z` and `map` if not the ground of Felucca). A missile flies at its `target` (a serial or a spot). Gives back how many effects were sent (`shots`), how long it lasts (`lasts`, seconds) and how many were left out (`trimmed`). What it looks like only: nobody is harmed. 404 for an effect, serial or map there is not; 409 with no place given and no character of yours in the game.',
    params: {
      effect: 'the effect, by name',
      at: 'optional: a serial, or a spot `{ x, y, z?, map? }`; your character if not said',
      target: 'optional: for a missile, a serial or a spot',
      facing:
        'optional: the way it faces, 0 north round by the east to 7; that of whoever it plays on if not said',
      numbers:
        'optional: its numbers by key (`range`, `speed`, `repeat`, `reverse`...), as /effects lists them; each kept within its least and most',
    },
  },
  '/api/effects/save': {
    area: 'content',
    summary:
      "Makes an effect from a definition (an effect written as JSON, of the effects library's parts: https://uojs.dev/docs/scripting/effects#written-as-json-on-the-panel), or changes one made before, kept with the shard and played by name from then on, with [fx, on the panel and with /effects/play. It is checked by planning it at its numbers' least, default and most; 422 with what is wrong. A name of the game's own effects is refused. Kept as a definition of the kind `effect` (see /definitions). Event definition.saved.",
    params: {
      name: '3 to 40 letters, numbers, spaces, hyphens or apostrophes',
      description: 'optional: what it looks like',
      group: 'optional: where it is listed; "made on the panel" if not said',
      numbers:
        'optional: the numbers it is made from, by key, each `{ "label", "least", "most", "default" }`; its definition uses them as `"$key"`',
      definition: 'the effect, as JSON',
      renamedFrom:
        'optional: the name it had, to rename it: 422 if another effect has the new name (none is overwritten), and the old name is deleted once the new is saved',
    },
  },
  '/api/effects/delete': {
    area: 'content',
    summary:
      'Deletes an effect made on the panel. Those placed in the world under its name no longer play. Event definition.deleted. 404 for one there is not.',
    params: { name: 'the effect' },
  },
  '/api/effects/place': {
    area: 'world',
    summary:
      "Places an effect in the world, kept with the shard, to play there over and over while a player is near enough to see it (the effects system's setting): mist in a crypt, sparkles at a shrine. Where your character stands if not said. Event effects.placed. 409 with 500 placed already, or nowhere to put it.",
    params: {
      effect: 'the effect, by name',
      at: 'optional: a serial (where they stand now) or a spot `{ x, y, z?, map? }`',
      every: 'optional: seconds from one playing to the next, 1 to 3600 (10 if not said)',
      facing: 'optional: the way it faces, 0 north round by the east to 7',
      numbers: 'optional: its numbers by key, as /effects lists them',
    },
  },
  '/api/effects/unplace': {
    area: 'world',
    summary: 'Takes a placed effect away. Event effects.unplaced. 404 for one there is not.',
    params: { id: 'the placed effect, as /effects lists it' },
  },
  '/api/effects/stop': {
    area: 'world',
    summary:
      'Stops an effect or aura playing (`id`, from /effects/playing), or every one (`all`: true). What clients have been sent still plays out. Event effects.stopped. 404 for one not playing.',
    params: { id: 'optional: which, by its id', all: 'optional: true for every one' },
  },
  '/api/schedule/run': {
    area: 'world',
    summary:
      'Does a job now, as /schedule lists it by name (its own time is not changed), or says an announcement now. Event schedule.ran (with `byStaff`) for a job, schedule.announced for an announcement. 404 for no such job.',
    params: { name: 'the job, or "announcement <id>"' },
  },
  '/api/schedule/announce': {
    area: 'world',
    summary:
      'Words to everyone in the game at a time, by a rule in the shard\'s time zone (`{"once": "2026-12-31T20:00"}`, `{"every": "week", "on": "friday", "at": "20:00"}`), with warnings so many minutes before ("In 15 minutes: ..."). Kept over a restart; a time missed while the server was down is not said late. Event schedule.announced as it is said. 400 for a rule that is wrong, or a time gone by.',
    params: {
      words: 'what is said, at most 200 letters',
      rule: 'when: a rule, as JSON',
      warn: 'optional: minutes before to warn, as [15, 5] or "15, 5"',
      hue: 'optional: its colour',
    },
  },
  '/api/schedule/unannounce': {
    area: 'world',
    summary: "Takes one of staff's announcements away. 404 for no such one.",
    params: { id: 'the announcement, as /schedule lists it' },
  },
  '/api/instances/end': {
    area: 'world',
    summary:
      'Ends an instance: everyone in it is sent back where they went in, and what was made for it is taken away. Event instance.closed. 404 for one not open.',
    params: { id: 'the instance, as /instances lists it' },
  },
  '/api/instances/leave': {
    area: 'world',
    summary:
      'Puts someone out of the instance they are in, back where they went in (with their pets). Event instance.left. 404 for one in none.',
    params: { serial: 'who' },
  },
  '/api/encounters/attach': {
    area: 'world',
    summary:
      "Gives a creature an encounter: it is fought in that encounter's phases, with its abilities, from its next fight; kept over a restart. 404 for a creature or encounter there is not; 409 for a player.",
    params: { serial: 'the creature', encounter: 'the encounter, by name' },
  },
  '/api/encounters/detach': {
    area: 'world',
    summary:
      "Takes a creature's encounter away: its adds go, and it fights as it would without. 404 for one with none.",
    params: { serial: 'the creature' },
  },
  '/api/encounters/reset': {
    area: 'world',
    summary:
      'Puts a boss back whole, its fight over, its adds gone. Event encounter.reset. 404 for one with no encounter.',
    params: { serial: 'the boss' },
  },
  '/api/encounters/phase': {
    area: 'world',
    summary:
      'Moves a boss to a phase of its fight (its next if not said), as if its time had come, beginning its fight if it had not: to try a phase out. Event encounter.phase. 404 for a phase there is not; 409 in its last.',
    params: { serial: 'the boss', phase: 'optional: the phase, by name' },
  },
  '/api/encounters/use': {
    area: 'world',
    summary:
      'Has a boss use one of its abilities now, whatever its time: to try it out. 404 for an ability there is not.',
    params: { serial: 'the boss', ability: 'the ability, by name' },
  },
  '/api/encounters/spawn': {
    area: 'world',
    summary:
      'Makes a creature and gives it an encounter: a boss made on the panel staged where it is wanted. Beside your character if not said. Gives back its `serial`. 404 for a creature or encounter there is not.',
    params: {
      kind: 'the creature, as /creatures names it',
      encounter: 'the encounter, by name',
      at: 'optional: a spot `{ x, y, z?, map? }`',
    },
  },
  '/api/currencies/add': {
    area: 'characters',
    summary:
      "Adds to what a character or an account holds of a currency (or takes from it, below nothing), written in its history with why and by whom. Event currency.changed. 400 for an amount that is no number, not a whole number of its steps, or that would leave less than nothing or more than its most; 404 for no such currency or character; 409 for an account's currency asked of a character with no account.",
    params: {
      currency: 'the currency, by name',
      serial: 'a character, by serial',
      account: 'or an account, by name',
      amount: 'how much, more or less',
      why: 'optional: why, for its history ("staff added" if not said)',
    },
  },
  '/api/currencies/set': {
    area: 'characters',
    summary:
      'Sets what a character or an account holds of a currency, written in its history with why and by whom. Event currency.changed. 400 for a value below nothing, past its most or not a whole number of its steps; 404 for no such currency or character.',
    params: {
      currency: 'the currency, by name',
      serial: 'a character, by serial',
      account: 'or an account, by name',
      value: 'what they are to hold',
      why: 'optional: why, for its history ("staff set" if not said)',
    },
  },
  '/api/currencies/grant': {
    area: 'characters',
    summary:
      'Gives a character or an account an unlock, whatever it needs or costs: open until it is taken back. Event unlock.opened (how: granted). 404 for no such set or unlock; 409 for one given already.',
    params: {
      set: 'the set of unlocks, by name',
      key: 'the unlock, by key',
      serial: 'a character, by serial',
      account: 'or an account, by name',
    },
  },
  '/api/currencies/revoke': {
    area: 'characters',
    summary:
      'Takes back an unlock that was bought or given: one earned stays open while what earns it holds. Event unlock.revoked. 409 for one never given.',
    params: {
      set: 'the set of unlocks, by name',
      key: 'the unlock, by key',
      serial: 'a character, by serial',
      account: 'or an account, by name',
    },
  },
  '/api/currencies/refund': {
    area: 'characters',
    summary:
      "Gives back what was spent on a shop's ranks (one ware's, or every one's), the ranks given up, as far as the currency's most allows. Event shop.refunded. 404 for no such shop or ware; 409 for a shop that gives nothing back, a ware that is no rank, or nothing spent.",
    params: {
      shop: 'the shop, by name',
      ware: 'optional: the ware, by key; every rank if not said',
      serial: 'a character, by serial',
      account: 'or an account, by name',
    },
  },
  '/api/currencies/rank': {
    area: 'characters',
    summary:
      "Sets how many times a character or an account has bought a shop's ware (the rank, for a rank), nothing taken or given: for putting right, or moving older saves. `spent` is what was paid for it; if not said, what was paid for the ranks kept (nothing for ranks added). Event shop.set. 400 for a rank that is no whole number from none to the ware's most; 404 for no such shop or ware.",
    params: {
      shop: 'the shop, by name',
      ware: 'the ware, by key',
      rank: 'how many times bought: the rank',
      spent: 'optional: what was paid for it in all',
      serial: 'a character, by serial',
      account: 'or an account, by name',
    },
  },
  '/api/currencies/give': {
    area: 'characters',
    summary:
      "Gives a character or an account a shop's ware for nothing, as if bought (its rank up one, its unlock opened, its thing given): an item or a ware of the script's own only to one in the game. Event shop.bought (free, by). 404 for no such shop or ware; 409 for one owned already, at its highest rank, locked (and why), or a thing for one away.",
    params: {
      shop: 'the shop, by name',
      ware: 'the ware, by key',
      serial: 'a character, by serial',
      account: 'or an account, by name',
    },
  },
  '/api/definitions/save': {
    area: 'content',
    summary:
      "Saves a definition made on the panel, new or changed, and makes it live at once: an effect is played by name, an encounter given to creatures. Checked first at its numbers' least, default and most; 422 with what is wrong and where. A name of the game's own is refused. Event definition.saved. In the panel, for admins only.",
    params: {
      kind: 'its kind',
      name: '3 to 40 letters, numbers, spaces, hyphens or apostrophes',
      description: 'optional: what it is',
      group: 'optional: where it is listed',
      numbers:
        'optional: the numbers it is made from, by key, each `{ "label", "least", "most", "default" }`, used in it as `"$key"`',
      definition: 'the definition, as JSON',
      renamedFrom: 'optional: its name before, where it is renamed',
    },
  },
  '/api/definitions/delete': {
    area: 'content',
    summary:
      'Deletes a definition made on the panel, and takes it out of the game. Event definition.deleted. 404 for one there is not. In the panel, for admins only.',
    params: { kind: 'its kind', name: 'its name' },
  },
  '/api/windows/show': {
    area: 'content',
    summary:
      'Show a preview to your own character in the game, as the client draws it, to check it in the real client. It opens as a kind of its own, closing none of your real windows. What is pressed in it is told back in /windows (`answer`) and never acted on; a button its preview says leads to another shows that one next, so a flow can be walked through. Admins only; 409 when no character of your account is in the game.',
    params: {
      window: 'the window, as /windows names it',
      preview: 'the preview, by name',
      theme: 'optional: a theme to draw it in',
    },
    panelOnly: true,
  },
  '/api/keys/create': { area: 'server', summary: 'Make an API key.', panelOnly: true },
  '/api/keys/revoke': { area: 'server', summary: 'Revoke an API key.', panelOnly: true },
};
