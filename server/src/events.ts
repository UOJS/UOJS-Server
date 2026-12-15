/**
 * Things that happen on the shard, announced in one place so that code outside
 * the game (the API's event stream, webhooks) can follow along without the
 * game knowing who is listening.
 *
 * The game only ever calls `emit`. It costs a push onto a ring of recent
 * events when nobody listens, and a listener that throws cannot hurt the game.
 */

export interface GameEvent {
  /** Counts up from 1 for as long as the server runs; a listener that reconnects asks for what came after the last one it saw. */
  id: number;
  time: string;
  type: string;
  data: Record<string, unknown>;
}

/** Every event the server announces, with what it means. The API lists these for whoever writes against it. */
export const EVENT_TYPES: Readonly<Record<string, string>> = {
  'server.started': 'The server finished starting and is accepting players.',
  'server.stopping': 'The server is shutting down.',
  'server.restart-scheduled':
    'Staff, a key or the daily restart set the server to restart or shut down after a countdown that warns the players in the game (`kind`: restart or shutdown; `inSeconds`; when it ends, `at`; the `reason` or null; `by`; `daily` for the daily restart).',
  'server.restart-cancelled':
    'A restart or shutdown counting down was called off, and the players told (`kind`, when it was to be, `at`, its `reason`, who cancelled it, `by`, who began it, `startedBy`, and `daily`).',
  'server.restart-postponed':
    'A restart or shutdown was put off as its time came, because the world could not be saved (`problem`): the server stays up, the players are told it is postponed, and the save is tried again each minute (next at `at`) until it works and the server goes down, or the countdown is cancelled (`kind`, `reason`, `by`, `daily`). Said once for each countdown.',
  'server.update-started':
    'An update of UOJS from the panel or the API began (`by`, the commit it runs, `from`, and the countdown to the restart asked for, `inSeconds`): it checks, backs up, updates the UOJS folder with Git, installs what the new version needs, and restarts after a countdown that warns the players. On a login service, `service` is true: it updates the folder for every shard.',
  'server.update-finished':
    'An update from the panel is over: `ok`, or `cancelled` before any file changed, or neither, with the `problem`; the commits it went `from` and `to`, whether the files `changed`, whether UOJS `restarted` on them, and `by`. A successful one is told once UOJS is up again on the new version. On a login service, `service` is true.',
  'shard.crashed':
    'On a login service: a shard it runs stopped without being asked (`shard`, its `folder`, its `exitCode`, or the `signal` that ended it), with how many times it has in five minutes (`crashes`), whether it is being started again (`restarting`, in `inSeconds`) or left stopped, and the last of what it printed (`lines`, 20 at most).',
  'shard.recovered':
    'On a login service: a shard that stopped unasked was started again and is accepting players (`shard`, `folder`, and how many times it had stopped in five minutes, `crashes`).',
  'server.backup': 'A backup of the world was written.',
  'server.backup-copy-failed':
    'A backup could not be copied to the second folder (Copy backups to): the `file`, the `folder` and the `problem` (neither said on a hosted shard). The backup itself is kept as it was.',
  'server.disk-low':
    "The drive the world is on has fallen below the room warned of (`freeMb`, `totalMb`, `limitMb`, and `why`: limit, under the setting, or backups, under three times the newest backup's `backupMb`; the data folder as `path`, but on a hosted shard). Told once, until it is back above. On a login service, the service's own drive says so with `service` true.",
  'server.save-failed':
    'Saving the world failed (`message`, and `diskFull` where the disk has no room left). What changed is kept and tried again at every save; told once, until a save works again.',
  'server.unsaved':
    'Something in the world could not be saved for what it is (`what`, `message`), such as a value a script keeps that cannot be written. The rest was saved; it is tried again at every save, and told once.',
  'server.checkpoints':
    "The thread that writes the world to disk stopped (`reason`), so saves are written on the game's own thread again, which can hold the game for longer until the shard restarts. Nothing is lost by it.",
  'server.slow-tick':
    'A tick of the game loop took longer than the profiler allows (`ms`), with the work that took most of it (`within`: `label`, `ms`); the same again within a minute is counted (`repeats`, `worstMs`) and not announced again.',
  'server.slow-call':
    "One piece of work took longer of its own time than the profiler allows: a script's call, a packet, an event's listeners, a timer, a save (`label`, `ms`, and `about`, where it is known, such as the connection a packet came from).",
  'server.stall':
    "The whole server was held for longer than the profiler allows (`ms`) between ticks, with what ran meanwhile (`within`); garbage collection is among what it names. With the processor time the game\'s thread used over the span checked (`cpuMs` over `sampledMs`: far less when it was waiting on the machine, not working) and the machine's memory free (`freeMemoryMb`).",
  'server.profile':
    'A CPU profile recording is done (`name`, `seconds`, `busyPercent`, and the five functions that took the most time of their own, `top`).',
  'server.restore':
    'A restore from a backup was asked for, to be done when the server next starts, or the asking was taken back. With `moment`, the world is to start as it was then: the backup, carried forward by the change journal.',
  'server.restored':
    'The server started from a backup, as was asked (or from a `moment`, the backup carried forward by the change journal); the world as it was is kept as a backup of its own.',
  'era.changed':
    'The world moved to another era. A backup made just before is kept, and is the way back.',
  'settings.changed': 'A setting was changed on the running server.',
  'login-service.connected':
    'The shard connected to its login service (url): it is in the shard list, and shares its accounts and firewall.',
  'login-service.lost':
    'The shard lost its login service (url): new logins wait, and accounts cannot be changed, until it connects again.',
  log: 'A warning or an error was written to the server log.',
  'admin.action': 'Something was done through the admin panel or the API, or was refused.',
  'account.created': 'An account was created, by first login or by an admin.',
  'account.deleted': 'An account was deleted.',
  'account.login': 'An account passed the login server.',
  'account.login.refused':
    "A login was refused: wrong password (or from an address the account is kept from), banned (reason 2, with the ban's `until`, null for good, and its `banReason`), unknown, or (reason 4) a new account its address may not make.",
  'account.login.throttled':
    'A login waited its turn (waitMs) because its address had lately got passwords wrong.',
  'account.changed':
    "Staff changed an account's comments (a new one's words as `added`, from the panel or [note), tags or the addresses it is kept to, its access level (what: role, role: the level's key, gm, admin, owner or one the shard made, or empty for none, and level: its name), or its kind on this shard (what: kind, and kind: full or endless, Endless Journey's free account; by staff, or by the endless-accounts script: by new account or lapse).",
  'staff.levels':
    'The access levels changed: one made, renamed, reordered, deleted or given other permissions (`levels`: their names, lowest first).',
  'account.banned':
    'An account was banned (`account`, `by`, `reason` where one was given), for good (`until` null) or until a time (`until`, an ISO time). Its player is put out of the game.',
  'account.unbanned':
    "An account's ban was lifted (`account`, `by`, `reason` where one was given): by staff, or by the server as a timed ban was found run out at a login (`expired`).",
  'connection.refused':
    'A connection was turned away as it was made: by the firewall (with the entry), or past the limit of connections from one address.',
  'firewall.added': 'An address, block or pattern was put in the firewall.',
  'firewall.removed': 'An address, block or pattern was taken out of the firewall.',
  'character.created': 'A player made a new character.',
  'character.deleted': 'A character was deleted.',
  'player.enter': 'A character entered the world.',
  'player.leave': 'A character left the world.',
  'player.disconnect':
    "A player's connection closed and their character lingers in the world for a while (seconds) before it leaves; playing it again within that time picks it back up (player.enter with rejoined).",
  'player.speech': 'A player said something aloud.',
  'player.resurrected': 'A dead player was brought back to life.',
  'staff.command': 'A staff member ran a command in the game.',
  'items.recreated':
    "Staff made anew, with new serials, things a character had at a moment the change journal keeps (`character`, `name`, `moment`, `bank`, `by`, and `items`: each one's old serial `from`, new `serial`, `itemId` and `amount`).",
  'design.saved':
    'Staff saved a design: captured from the world, made from pieces sent, or renamed (`name`, how many `pieces`, `by`, and `renamedFrom` for a rename).',
  'design.deleted': 'Staff deleted a design (`name`, `by`). What was stamped from it stays.',
  'design.stamped':
    'Staff stamped a design down in the world ([stamp, or the panel): the stamp `id`, the `design`, where (`map`, `x`, `y`, `z`), how many `pieces` were laid and `by` whom.',
  'design.unstamped':
    'Staff took a stamp back: its `id`, the `design`, where (`map`, `x`, `y`), how many pieces were `removed` and `by` whom.',
  'staff.frozen': 'Staff froze a player where they stand ([freeze, or the panel).',
  'staff.unfrozen': 'Staff let a frozen player move again.',
  'staff.squelched': 'Staff squelched a player: their words go nowhere until unsquelched.',
  'staff.unsquelched': 'Staff let a squelched player speak again.',
  'staff.blessed':
    'A character was blessed ([blessed, [set blessed, the Staff window or the panel): nothing can harm them and they can harm nothing. `by` is who did it, where known.',
  'staff.unblessed': 'A character is no longer blessed.',
  'staff.kicked':
    'Staff put a player out of the game ([kick, or the panel): `serial`, `name`, `by`, and `reason` where one was given.',
  'staff.warned':
    "Staff warned a player ([warn, or the panel): `serial`, `name`, `account`, `by` and `reason`. It is written on the account's history; `delivered` is false when they were not in the game, and are shown it as they next log in.",
  'mobile.death':
    'A player or a creature died: the victim and killer (each with kind and its slayer groups, paragon and summoned for a creature, and the regions they stood in), the owner of a pet or summoned killer, and the damagers, everyone who hurt the victim with the harm they did, most first; and the blow, the weapon or spell that landed the last of it.',
  'combat.hit': 'A blow or an arrow landed, by a player or on one.',
  'player.healed': 'A player was healed with bandages, or healed someone or something with them.',
  'player.poisoned': 'A player was poisoned.',
  'scripts.setting':
    'A setting one of the scripts offers was changed, or put back as the script has it.',
  'scripts.switched':
    'A script was switched off or back on, or one from another era was mixed in or taken out again.',
  'craft.made':
    "A player made something by a trade: what, how many, whether exceptional and, if so, whether it bears the maker's mark (`marked`: a grandmaster's, as they chose), the coloured metal, leather or wood it was made of (`material`), and from Mondain's Legacy on, for one making quest items, whether a quest took it (`questItem`); for a tinker's container trap, the sort laid (`trap`: dart, poison or explosion) and the chest it was laid on (`on`, its serial).",
  'craft.repaired':
    'A player repaired a weapon or a piece of armour (with a repair service contract, if contract is true).',
  'craft.resmelted': 'A smith melted arms or armour back into ingots.',
  'craft.altered':
    "From Stygian Abyss on: a thing was altered into a gargoyle's at a soul forge (trade; item, what it was; into, what it is now; graphic; contract, true for an alter service contract's).",
  'craft.enhanced':
    "A smith tried to enhance arms or armour with a coloured metal (from Age of Shadows on), or from Mondain's Legacy on a tailor with leather or a carpenter or bowyer with a coloured wood (`metal` names it): success, failure, or broken.",
  'resource.gathered':
    "A player dug ore or cut wood: of a coloured vein's `metal`, or from Mondain's Legacy on a coloured tree's `wood`; what a grandmaster lumberjack finds besides (bark, fungi, a switch, a plant or amber) is `bonus`; from Stygian Abyss a grandmaster miner set to dig gems finds one (`what` gem, `gem` its name) in place of ore.",
  'pet.tamed': 'A player tamed a creature.',
  'pet.stabled':
    'A player left a pet with a stable master or at a stable post (`master`, who; `pet`, its name).',
  'distillery.distilled':
    'From High Seas on: a player distilled liquor into a liquor barrel at a distillery (`liquor`, `strong` for a double distillation, `barrel`; who).',
  'battle-chickens.hatched':
    "From Stygian Abyss on: a player hatched a chicken lizard egg (`battle` for a battle chicken lizard), or from Time of Legends the Dragon Turtle's egg (`dragonTurtle`).",
  'battle-chickens.cooped':
    'From Stygian Abyss on: a player kept a chicken in a chicken coop (`master`, `pet`).',
  'pet.released':
    "A pet was let go by its master, or went wild for want of care, or was let go as its master's character was deleted (why: master deleted; one stabled is gone).",
  'pet.transferred': 'A pet was given by one player to another.',
  'pet.renamed':
    'A creature was given a new name from its paperdoll: by its master, or by staff (who may rename anyone of a lower rank).',
  'help.paged':
    'A player paged staff from the help menu: the page, its kind (question, stuck, bug, harassment...), where they were, and whether it starts urgent (`urgent`). The queue is GET /api/pages.',
  'help.handled':
    'Someone took a page on: a staff member in the game, or someone on the admin panel.',
  'help.abandoned': 'Whoever was handling a page gave it up, back to the queue.',
  'help.answered':
    "Staff answered a page's sender: in their own words, or with a predefined response.",
  'help.removed':
    'A page left the queue into the page history (`why`): handled, answered (answered and closed), deleted, taken back by its sender (cancelled), or dropped when its sender left the game (logout).',
  'help.assigned':
    'A page was assigned to a staff account (`account`), or the assignment taken off (`account` null): by staff, or by handling it (`by`).',
  'help.noted': 'Staff added a note to a page (`by`, `text`), which the player never sees.',
  'help.urgent':
    'Staff marked a page urgent (`urgent` true) or took the mark off (false); a harassment page that starts urgent says so on help.paged.',
  'help.paging':
    'Staff stopped a player paging them (`squelched` true), or let them page again (false): `serial`, `name`, `by`, and `reason` where one was given.',
  'help.stuck':
    'Someone was taken out of where they were stuck, to a town of the stuck menu: by their own choice, or by staff.',
  'ethics.joined':
    'Someone took an ethic, Hero or Evil: by its words at an ankh, or given it by staff.',
  'ethics.left':
    'Someone lost their ethic: no longer eligible (out of their faction, or a Hero turned murderer), or taken away by staff.',
  'ethics.power':
    "A follower of an ethic won life force: killing one of the other ethic's, or a creature that sides with it.",
  'spellweaving.learned':
    "A character learnt Spellweaving, an arcanist's art (from Mondain's Legacy on): by the arcanists' quests, or from staff (by).",
  'spellweaving.forgotten': 'Staff took Spellweaving away from a character (by).',
  'holiday-gift.given':
    "While staff give it, a character entering the game (or one staff gave it to) was given a year's holiday gift (year): High Seas' 2014 box of a marble fireplace, a grinder, a steam powered beverage maker and a power scroll book, in their bank box; or from Time of Legends on the year's token (2015 to 2017; 2018 and 2019 from Endless Journey), in their pack or bank.",
  'holiday-gift.redeemed':
    "A player used a holiday gift token (year) and chose its gift (gift, its key): the gift box made (box) holds it, with a gingerbread cookie and, for 2018 and 2019, a poinsettia (2018 also the Town Cryer's special edition).",
  'holiday-gift.jewel-taken':
    'From Endless Journey on: a player took a piece of jewelry back out of a jewelry box, through its window (the character, `box`, `thing`).',
  'anniversary-gifts.given':
    "From Mondain's Legacy on: a character was given a year's anniversary gift (`year`), or the ticket to choose it by, in their pack or bank box (who).",
  'anniversary-gifts.redeemed':
    "From Mondain's Legacy on: a player used an anniversary token or ticket and chose its gift (`year`, 9 for the 9th anniversary's; `gift`; who).",
  'recipe-book.added':
    "From Endless Journey, a recipe scroll was put in a recipe book (book) by someone (recipe, the scroll's number).",
  'recipe.learned':
    "A character learnt the recipe of one of Mondain's Legacy's recipe scrolls (recipe, its number; trade; item): from the scroll (scroll true), from Jamal's quest (the bone machete), or from staff (by).",
  'recipe.forgotten': 'Staff took a recipe away from a character (by).',
  'titles.chosen':
    'From Stygian Abyss on, a player chose a title in the titles menu, or staff set one (by): place (prefix, suffix, champion, overhead or subtitle) and title (null when cleared).',
  'titles.champion':
    "A player's champion title changed: points from a spawn's creatures slain brought them to a new one, the Harrower's title of Evil was given, or staff set the points (by); type is the spawn, or harrower.",
  'mastery.chosen':
    "From Stygian Abyss on, a character's mastery changed: won by its quest (a bard's), switched from the Book of Masteries or learnt (from Time of Legends), or set by staff (by); mastery is the skill they are on, or null when they are on none, with its level, and learnt the one learnt where that is another.",
  'mastery.song':
    "From Stygian Abyss on, a mastery's song or ability began (with whom it is on, for a foe's) or ended (ended: true): Inspire, Invigorate, Resilience, Perseverance, Tribulation, Despair.",
  'mastery.ability':
    "From Time of Legends, one of its masteries' abilities began (ability, with whom it is on, on) or ended (ended: true): Death Ray, Nether Blast, Warcry, Thrust, Combat Training and the rest.",
  'mastery.primer':
    'From Time of Legends, a character read a mastery primer and learnt its volume (mastery, volume).',
  'specialization.learned':
    "A character learnt what one of Publish 16's specialization books teaches (specialization: glassblowing, masonry, sandMining, stoneMining or, from Stygian Abyss, basketWeaving, mechanicalLife or gemMining; book, its title): by reading it, or from staff (by).",
  'specialization.forgotten':
    'Staff took what a specialization book teaches away from a character (specialization, book, by).',
  'chat.message': 'Someone spoke in a channel of the chat window.',
  'chat.joined': 'Someone joined a channel of the chat window.',
  'chat.left': 'Someone left a channel of the chat window.',
  'chat.created': 'A channel of the chat window was made: by a player who named it, or by staff.',
  'chat.removed':
    'A channel of the chat window was taken away: the last of its users left it, or staff removed it.',
  'profiles.changed': "A player's profile was written: by its owner, or by staff (staff true).",
  'pet.died': 'A pet died.',
  'pet-training.begun':
    'From Time of Legends: a pet began its animal training (`pet`, its `points` and `slots`).',
  'pet-training.ready':
    "From Time of Legends: a pet's training progress is full, and it may be trained (`pet`, `points`).",
  'pet-training.trained':
    'From Time of Legends: a pet was trained in a property (`pet`, `master`, `point` as "stat:str" or "move:ArmorIgnore", `value`, `cost`, its `slots` and the `points` left).',
  'pet-training.ended':
    "From Time of Legends: a pet's training was ended, its points unspent (`pet`, `slots`).",
  'pet-training.power-hour':
    "From Time of Legends: a pet's daily Power Hour of training began or ended (`pet`, `on`).",
  'pet-training.adjusted':
    "From Endless Journey (Publish 110): a pet's impossible numbers were drawn again from its kind's (`pet`, the `stats` changed).",
  'shatter-potion.thrown':
    'From High Seas: a shatter potion broke on someone (`by`, `target`, how many of their potions were `broken`).',
  'pet.lapsed':
    'From Endless Journey (Publish 111): a pack animal or hireling the auto stable kept a day, unclaimed, was let go with its pack (`id`, `name`, `kind`, `owner`).',
  'player.cured': 'A player was cured of poison, by a spell or a bandage.',
  'player.hidden': 'A player went into hiding, by skill or by spell.',
  'player.warmode': 'A player went into war mode or out of it (on), from their client.',
  'player.meditation':
    'A player went into a meditative trance (on), or came out of it: by a step, an action or a blow.',
  'jail.jailed': 'Staff sent a player to jail (by).',
  'jail.released': 'Staff let a player out of jail (by).',
  'world.decorated':
    "Staff placed the world's decoration: how many things (placed), how many of them the towns' doors (doors), and the ServUO classes left out.",
  'khaldun.placed':
    "Staff placed Khaldun's moving parts in Felucca (placed, how many things), or took them away (removed).",
  'ml-dungeons.placed':
    "From Mondain's Legacy on: staff placed the ways into its dungeons and the Citadel's secret walls (placed, how many things), or took them away (removed).",
  'player.revealed': 'A hidden player came back into sight.',
  'disguises.kit':
    "A member of the Thieves' Guild disguised themselves with a disguise kit (name, the one they go by now; seconds, of play).",
  'disguises.ended':
    "A disguise kit's disguise ended: its time ran out, its wearer died, or staff ended it.",
  'skill.gain': 'A player gained in a skill through use: points now, was before, and gained.',
  'spell.cast': 'A player began casting a spell (its school too).',
  'spell.loosed':
    "A player's spell came off: its target (someone, a thing, or a spot), and reflectedBy where a ward turned it back on the caster.",
  'justice.criminal': 'A player was flagged a criminal.',
  'justice.murder': 'A player was reported for murder by their victim.',
  'guards.called': 'A town guard was sent after someone.',
  'vendor.bought': 'A player bought from a vendor.',
  'vendor.sold': 'A player sold to a vendor.',
  'bank.opened': 'A player opened their bank box.',
  'bank.check': 'A banker wrote a player a bank check (amount) from the gold in their bank.',
  'account.ghost.moved':
    "From Endless Journey (Publish 109): an Endless Journey account's player dead over thirty minutes in the game was taken somewhere safe on the facet (to).",
  'account.gold':
    "From Time of Legends: an account's gold on this shard changed (change, and the gold it now holds), and why: bank (gold or a check put in the bank, a payment from or into it), check, trade, secure, collection, auction, wall safe or staff.",
  'account.secure':
    'From Time of Legends: a character moved gold between the bank and their secure account (change, and what it now holds).',
  'account.wall-safe':
    "From Time of Legends: gold was put in a house's wall safe or taken out (safe, change, and what it now holds), through the character's secure account.",
  'auction-safe.started':
    "From Time of Legends: a house's owner began an auction at an auction safe (safe, item, startBid, buyout, minutes).",
  'auction-safe.bid':
    'From Time of Legends: a bid at an auction safe became the winning bid (safe, and the current bid).',
  'auction-safe.ended':
    'From Time of Legends: an auction ended, with its winner, the price and what the seller was paid (after the Buy Now fee), or with no bids (winner null).',
  'auction-safe.claimed':
    'From Time of Legends: the winner of an auction took the item from the safe.',
  'auction-safe.returned':
    'From Time of Legends: an auction was stopped, its win went unclaimed, or its house came down (why).',
  'player-vendor.placed':
    'A player placed a vendor or a barkeeper (kind) in a house, from a contract.',
  'player-vendor.sold': 'A player vendor sold something to a player, for the price its owner set.',
  'player-vendor.paid': 'A player vendor took its wages from its gold.',
  'player-vendor.left':
    'A player vendor or barkeeper left: dismissed, unpaid, its rental over, or its house gone (why). What it held is left where it stood, or (from Age of Shadows on, in a house) in its moving crate or a vendor inventory.',
  'player-vendor.contract': "A house's owner placed a vendor rental contract in their house.",
  'player-vendor.renewed':
    "A rented vendor's contract was renewed (price), from the gold it holds.",
  'player-vendor.inventory':
    "A vendor's goods and gold were kept as a vendor inventory, for its owner to reclaim from the house sign.",
  'board.posted': 'A player posted on a bulletin board: a thread, or a reply to one (thread).',
  'house.board.posted':
    "A message was posted on a house's player bulletin board, or its owner posted the board's greeting (greeting).",
  'schedule.ran':
    'A job was done by the clock (`job`, the moment it was due, `at`, in seconds since 1970, how many seconds `late`, how many times it fell due while the server was down and was `missed`, and whether done now by staff, `byStaff`).',
  'schedule.announced': "One of staff's announcements was said (`id`, the `words`).",
  'season.started':
    'A season began, or was switched on, or was found begun as the server came back (`season`, its `from` and `to`, in seconds since 1970).',
  'season.ended':
    'A season ended, or was switched off, or was found ended as the server came back (`season`, its `from` and `to`).',
  'instance.opened':
    'An instance was opened for a party (`id`, `kind`, its `room`, and the `party`, each as who they are).',
  'instance.entered': 'Someone came into an instance (`id`, `kind`, who).',
  'instance.left':
    'Someone left an instance, or was put out, and was sent back (`id`, `kind`, `serial`, who, and `why`: left, away, time, ended, staff, empty or interrupted).',
  'instance.closed':
    'An instance ended, everyone sent back (`id`, `kind`, `why`, how many `seconds` it was open, and the serials of `everyone` who was in it).',
  'encounter.started':
    "A boss's fight began (`serial`, `name`, its `encounter`, and the serials of its `foes`).",
  'encounter.phase':
    'A boss moved to a phase of its fight (`serial`, `name`, `encounter`, `phase`, `phaseNumber`).',
  'encounter.enraged':
    "A boss's fight went on so long that it enraged (`serial`, `name`, `encounter`).",
  'encounter.reset':
    'A boss was put back whole, its fight over (`serial`, `name`, `encounter`, and `why`: left, its foes gone, or staff).',
  'encounter.won':
    'A boss was slain (`serial`, `name`, `encounter`, how many `seconds` the fight took, and the `credit`: who did how much harm, the most first).',
  'definition.saved':
    "Staff saved a definition made on the panel, new or changed, and made it live (by; its `kind`: effect, encounter or one of a script's own; `name`, and whether it was `new`).",
  'definition.deleted': 'Staff deleted a definition made on the panel (by; `kind`, `name`).',
  'currency.changed':
    "What a character or an account holds of a game mode's currency changed (`currency`; the `owner`'s name, with the `account` for an account's and the `serial` for a character's; what it `was` and is `now`, the `change`, `why`, and `by` which of staff, if staff).",
  'unlock.opened':
    'An unlock opened to a character or an account (`set`, `key`, `owner`, `account` or `serial`, and `how`: earned, as it was first seen to be, though not at the first look at a holder, which takes what is open as it stands; bought, `by` staff where staff said so; or granted, `by` staff).',
  'unlock.revoked':
    'Staff took back an unlock that was bought or given (`set`, `key`, `owner`, `account` or `serial`, `by`).',
  'shop.bought':
    "A ware of a game mode's shop was bought (`shop`, `ware`, its `cost` in its `currency`, the `rank` had now of a rank, the `owner` who paid, `account` or `serial`, and who, if in the game); or given for nothing (`free`, and `by` which of staff).",
  'shop.set':
    "Staff or a script set how many times a ware of a game mode's shop was bought, nothing taken or given (`shop`, `ware`, the count it `was` and is now, `count`, what was `spent` in its `currency`, `owner`, `account` or `serial`, and `by`).",
  'shop.refunded':
    "What was spent on a shop's ranks was given back, the ranks given up (`shop`, the `wares`, the `amount` given back in its `currency`, `owner`, `account` or `serial`, and `by` which of staff).",
  'effects.placed':
    'Staff placed an effect in the world, to play there over and over while players are near (by; `id`, `effect`, `map`, `x`, `y`, `z`, `every`).',
  'effects.unplaced': 'Staff took a placed effect away (by; `id`, `effect`).',
  'effects.stopped': 'Staff stopped effects playing (by; `id`, or `all` and how many: `count`).',
  'house.placed': 'A house was built.',
  'house.addon.placed':
    'An add-on (a forge, a loom, a training dummy...) was placed in a house from its deed.',
  'house.addon.redeeded': 'An add-on was taken apart with an axe, for its deed.',
  'heritage-items.redeemed':
    "From Mondain's Legacy on: a player used a Heritage Token and chose one of its items (`choice`, its number; `kinds` made; who).",
  'heritage-items.placed':
    "From Mondain's Legacy on: a heritage decoration was placed in a house from its deed (`deed`, `house`; who).",
  'harpsichords.song':
    'From High Seas on: a player fed a harpsichord roll into a placed harpsichord, which can now play its `song` (who).',
  'crafted-door.placed':
    "From Time of Legends on (Publish 90): a mason's or tinker's House Only door was set down where it may stand, in a house by its owner or a co-owner, or by staff (the character, `door`, `kind`, `house`).",
  'house.decorated':
    "A house's owner or co-owner turned, raised or lowered something in it with the interior decorator (house, thing, how, graphic, z).",
  'house.demolished': 'A house was removed.',
  'house.converted':
    'A classic house was made customizable: a foundation in its place (from, house), what it held in its moving crate.',
  'house.replaced':
    "From Endless Journey (Publish 101): a keep or castle's owner swapped it for another of its kind, a contest design or the classic one (from, house, multi, cost: what was paid, or given back below nothing), what it held in its moving crate.",
  'house.condemned':
    'From Endless Journey (Publish 108): a house came into danger of collapsing and was condemned, made private and its lists cleared (house, name, owner).',
  'house.collapsed':
    "From Endless Journey (Publish 108): a fallen house's ground was fenced off for an hour and what lay in it packed into barrels (house, owner, map, x, y, barrels, packed, deleted).",
  'house.barrel.broken':
    "A fallen house's barrel was broken open, its things to the players within two tiles (site, given: how many to each by serial).",
  'house.design.begun': "A house's owner opened the design tool for it.",
  'house.design.ended': 'The design tool was closed for a house, committed or not.',
  'house.design.committed': "A house's owner committed a design (pieces, doors, cost).",
  'reward.claimed': "A player chose a veteran's reward (reward, year) for their account's age.",
  'reward.stat':
    "From Mondain's Legacy: a character of an account half a stretch old took the veterans' stat reward, five more points of stat cap (statCap).",
  'reward.titles':
    "From High Seas: a character was given the veterans' titles its account's age has reached (titles, by the client's numbers).",
  'veteran-reward-items.soulstone':
    "From Mondain's Legacy: a player stored a skill in a red soulstone or took it back (`what`: stored or absorbed, `skill`, `value`).",
  'veteran-reward-items.portal':
    'From Stygian Abyss: a crystal portal, or from High Seas a corrupted one, carried a player (`portal`, `to`).',
  'veteran-reward-items.bound':
    "A bracelet of binding carried a player to its twin's wearer (`to`), or from High Seas a greater one was bound with another player (`with`, `slot`).",
  'veteran-reward-items.statue':
    "From Mondain's Legacy: a veteran's character statue was sculpted, demolished for its deed or taken down by staff (`what`, `id`, `house`).",
  'veteran-reward-items.engraved':
    "From Mondain's Legacy: a weapon engraving tool engraved a weapon, or a tinker's statuette engraving tool a monster statuette (`serial`, `text`).",
  'reward-addons.harvested':
    "From Mondain's Legacy on: something was taken from a veteran's house add-on (`addon`, its `deed`, `what`; who): a tree's or plant's yield, a Gargish Totem of Essence's essence.",
  'reward-addons.fired':
    "From Mondain's Legacy on: a veteran's decorative cannon was fired (`addon`, the charges `left`; who).",
  'reward-addons.recharged':
    "From Mondain's Legacy on: a veteran's decorative cannon was given charges (`addon`, `charges`; who).",
  'reward-addons.raised':
    "From Mondain's Legacy on: an Ankh of Sacrifice brought a ghost back to life (`addon`; who).",
  'reward-addons.charged':
    "From Mondain's Legacy on: a crafting station took charges from a tool (`addon`, its `uses` now; who).",
  'reward-addons.repaired':
    "From Mondain's Legacy on: a repair bench mended an item (`addon`, `trade`, `item`, the `charges` left; who).",
  'reward-addons.golem':
    "From Mondain's Legacy on: a gadgetry table built a golem (`addon`, `golem`, its `str`; who).",
  'reward-addons.recovered':
    "From Mondain's Legacy on: a lighthouse recovered its owner's lost ship into their house (`owner`, `name`, `house`, `docked`, the docked ship).",
  'enchanted-apple.eaten':
    "From Mondain's Legacy: a player ate an enchanted apple, lifting their curses, or in High Seas failed to (`failed`).",
  'scripts.loaded': 'The scripts for creatures and items were read, at startup or again.',
  'scripts.site.connected':
    "The shard was connected to a member's account on the site packages come from (`site`, `username`): it may install the script packages they may download.",
  'scripts.site.disconnected':
    'The shard is no longer connected to the site (`site`); with `revoked`, the member revoked its key there.',
  'scripts.packages.synced':
    'Script packages from the site were added, removed, updated or synced (`how`): the folders `installed`, `updated`, `removed` and `moved` (from where a host installed them before), and how many had `problems`.',
  'script.error': 'A script failed to load, or threw while it was running.',
  'spawner.added': 'A spawner was placed.',
  'world.spawns':
    "The world's spawns were raised: the game's spawners (`points`, `spawners`, `skipped`, the kinds `unknown`) or the champion spawns (`champions`).",
  'spawner.changed':
    'A spawner was changed where it is (`id`, and as it is now: `kind`, `count`, `map`, `x`, `y`, `z`, `range`, `respawnSeconds`; as it was, `before`).',
  'spawner.removed': 'A spawner was removed.',
  'spawner.respawned':
    'Staff emptied a spawner and had it fill again at once, on the panel, through the API or in the game (`id`, `by`).',
  'spawners.bulk':
    'Staff did one thing to many spawners at once (`action`, its `value`, how many the filter `matched` and how many `changed`, `by`); each spawner changed says spawner.changed too.',
  'spawners.imported':
    "A spawner file was read (`added`, `changed`, `unchanged`, `removed`, how many `problems`; the spawn groups it made, `groupsMade`, replaced, `groupsReplaced`, and of this shard's kept, `groupsKept`; `by`).",
  'spawner.triggered':
    'A spawner that waits to be set off was: a player came within its range (id, and by: who).',
  'spawner.stage':
    "A spawner of stages went on to another stage, after enough kills, or fell back after too long unkilled (id, from, to, reason: 'kills' or 'reset').",
  'spawn-groups.saved':
    'A spawn group was made or changed (`name`, how many `entries`, whether it was `made` new, and how many spawners using it were `remade`).',
  'spawn-groups.removed': 'A spawn group was taken away (`name`).',
  'bulkorder.completed':
    "A player handed in a bulk order deed for its reward (with the `gold` it paid, which City Loyalty reckons its love by from High Seas; from Time of Legends the `points` it was worth, what it `banked`, the player's `mode` and whether it was `large`).",
  'champion.defeated': 'A champion of a champion spawn was killed.',
  'champion.artifact':
    "From Time of Legends: a fallen champion's own thing was given to one who fought it (`spawn`, `to`, `artifact`): the Dragon Turtle's egg.",
  'eodon.drop':
    "From Time of Legends: a creature slain in the Valley of Eodon gave its killer a drop (the player, `victim`'s kind): a tailor's recipe scroll (`recipe`, its number) into their pack, or a piece of Aloron's or Darden's armour (`armour`) into its body.",
  'eodon.macaws':
    "From Time of Legends: someone reached for a macaw nest's foil sheet in the Valley of Eodon, and its vicious macaws flew at them (the player, `nest`, how many `macaws`).",
  'shadowguard.prepared':
    "From Time of Legends: a party chose a Shadowguard encounter at the lobby's crystal ball and it is being prepared (`encounter`: bar, orchard, armory, fountain, belfry or roof; `instance`, 1 to 17; its `leader`; the `party`'s size). Thirty seconds later it begins.",
  'shadowguard.begun':
    'From Time of Legends: a Shadowguard encounter began, its party carried in (`encounter`, `instance`, `leader`, the `participants` by name).',
  'shadowguard.queued':
    'From Time of Legends: every instance of its kind being taken, a party was queued for a Shadowguard encounter (`leader`, `encounter`, its `place` in the queue).',
  'shadowguard.bested':
    'From Time of Legends: a Shadowguard encounter was bested (`encounter`, `instance`, the `players` inside, who are given the tower, or for the Roof the title Destroyer of the Time Rift).',
  'shadowguard.ended':
    "From Time of Legends: a Shadowguard encounter ended and its instance is free (`encounter`, `instance`, `why`: done, expired, failed, reset, removed or restart), everyone in it put out by the lobby's ankh.",
  'shadowguard.exited':
    'From Time of Legends: someone left a Shadowguard instance by Exit Shadowguard on their own menu (the player).',
  'shadowguard.flowing':
    "From Time of Legends: a spigot of Shadowguard's Fountain was opened onto a run of canal that reaches a drain (`instance`, how many of its four are now `running`).",
  'shadowguard.lieutenant':
    "From Time of Legends: one of Minax's lieutenants came onto Shadowguard's Roof (`instance`, its `kind`: anon, virtuebane, ozymandias or juonar; how many are `left` to come).",
  'shadowguard.artifact':
    "From Time of Legends: the last of Minax's lieutenants gave one who harmed it a Shadowguard artifact (the player, `artifact`), in their pack or bank box.",
  'eodon-tribes.kin':
    "From Time of Legends: one of the Valley of Eodon's tribesmen was harmed, and its kin of the same `tribe` near by joined the fight (`attacker`, the one harmed as `target`, those that `joined`).",
  'valley-of-one.hatchling':
    'From Time of Legends (Publish 92): a dragon turtle hatchling burrowed to safety for a player on Empty Nest (the player, its `nest`).',
  'valley-of-one.cub':
    'From Time of Legends (Publish 92): a tiger cub freed from its enclosure came home to the Kurak village for a player on Pride of the Ambush (the player).',
  'valley-of-one.lava-rock':
    'From Time of Legends (Publish 92): a player on The Great Volcano dug up a lava rock in the caldera (the player).',
  'valley-of-one.lava':
    "From Time of Legends (Publish 92): the Great Volcano's lava began to flow (how many `players` were in it).",
  'valley-of-one.placed':
    "From Time of Legends (Publish 92): the Valley of One's dragon turtle nests and tiger cub enclosures were laid (`placed`, how many) or taken away (`removed`).",
  'valley-of-one.statuette':
    'From Time of Legends (Publish 92): a pet tiger cub statuette gave its user their tiger cub (the player, the `cub`).',
  'myrmidex-threat.pledged':
    'From Time of Legends (Publish 93): a player pledged allegiance to a `side` of the Myrmidex Threat, `myrmidex` or `eodonians` (the player).',
  'myrmidex-threat.wave':
    'From Time of Legends (Publish 93): a `side` sent a wave into the Myrmidex Pits (its `slot`, 0 or 1, and its `size`).',
  'myrmidex-threat.front':
    "From Time of Legends (Publish 93): a side's wave in the Myrmidex Pits wholly `fallen` (the side, its `slot`), and the front moved.",
  'myrmidex-threat.victory':
    "From Time of Legends (Publish 93): a `side` won in the Myrmidex Pits, its wave at the other's banner; the `winners`, by serial, may take its quests.",
  'myrmidex-threat.awake':
    "From Time of Legends (Publish 93): the Kotl antechamber's eight stasis chambers lit, `zipactriotl` woke (its serial).",
  'myrmidex-threat.dark':
    "From Time of Legends (Publish 93): the Kotl antechamber's chambers went dark again.",
  'myrmidex-threat.hill':
    "From Time of Legends (Publish 93): a myrmidex hill rose in a tribe's `village` (its `x` and `y`, and the player it rose `by`).",
  'myrmidex-threat.placed':
    "From Time of Legends (Publish 93): the Myrmidex Threat's idols, banners, ways, chambers and spawners were laid (`placed`, how many) or taken away (`removed`).",
  'myrmidex-threat.title':
    'From Time of Legends (Publish 93): a player used a tribe title deed of the Myrmidex Threat and has its `title` (the player).',
  'myrmidex-quests.casino-win':
    "From Time of Legends (Publish 93): a player on Getting Even won a `game` at Fortune's Fire Casino, `wins` of its three (the player).",
  'eodonian-potions.drunk':
    'From Time of Legends (Publish 93): a player drank an Eodonian `potion`: barrab, jukari, kurak, barako, urali or sakkhra (the player).',
  'quest-time-for-legends.foe':
    "From Time of Legends: Hawkwind's foe of the day for A Time For Legends was drawn (`foe`, its kind).",
  'champion.scroll':
    "A champion spawn dealt a scroll (`spawn`, `to`, `kind`: power scroll or scroll of transcendence, its `skill` and `value`): a fallen champion's scrolls of power, or from Mondain's Legacy one won as the spawn was levelled (`levelling`).",
  'champion.puzzle':
    "From Stygian Abyss on: someone solved the Primeval Lich's lever puzzle (`spawn`, `by`) and was given one of its six rewards (`reward`: scroll of transcendence, black bone container, red bone container, gruesome standard, bag of gems or spawn decoration).",
  'guild.founded': 'A player founded a guild.',
  'guild.joined': 'A player joined a guild, from Samurai Empire on (accepting an invitation).',
  'guild.left':
    'A player left a guild, from Samurai Empire on: resigned, was kicked, or was taken out by staff.',
  'guild.disbanded': 'A guild came to an end, from Samurai Empire on.',
  'guild.war':
    'From Samurai Empire on: a guild proposed a war (proposed, with its hours and kills), one began (began), or one ended (ended: win, lose or draw as the guild saw it, surrender, or staff).',
  'guild.alliance':
    'From Samurai Empire on: an alliance was proposed, a guild joined or left one, or one dissolved.',
  'faction.joined': 'A player joined one of the factions.',
  'faction.left': 'A player was removed from their faction, having quit it.',
  'faction.sigil': "A town's sigil was stolen, corrupted or taken home.",
  'faction.captured':
    'A faction captured a town by placing its corrupted sigil on the town monolith.',
  'faction.commander': 'A faction elected a new commander.',
  'factions.ended':
    'The factions ended as the world came to High Seas (Publish 86): how many of their things, guards and shopkeepers were taken away, and how many members were let go.',
  'harrower.risen':
    'All six champion skulls were placed in the star room, and the Harrower rose in a dungeon of Felucca.',
  'harrower.defeated': 'The Harrower was killed in its true form.',
  'harrower.artifact':
    "One of the Harrower's artifacts was given after its defeat (`to`, who; `artifact`).",
  'doom.artifact':
    "A player won one of the artifacts of the Doom Gauntlet (`artifact`); from Time of Legends one of its fifteen rewards, said as `reward` (an artifact's key, `a legacy doom artifact`, `a doom recipe scroll` or `a prized item`), with the thing's `serial` and `where` it went (pack, bank, ground).",
  'doom.blood':
    "From Time of Legends: one of the Dark Father's three busiest foes was given the blood of the Dark Father (`amount`: 5, 3 or 2; `place`: 1 to 3).",
  'doom.converted':
    "From Time of Legends: Vrulkax made a player's Doom artifact into its gargoyles' form (`from`, `to`, the new thing's `serial`).",
  'doom.stolen': "A player stole one of Doom's stealable artifacts (`artifact`, its kind).",
  'stealables.stolen':
    "A player stole one of a dungeon's stealable artifacts (`region`: doom, yomotsu, fan dancer, bedlam, abyss, underworld, ararat, blackthorn or eodon; `artifact`, its kind).",
  'peerless.awakened':
    "From Mondain's Legacy on: a peerless master was called up at its altar by a whole offering (the altar, as `altar`, the master's kind as `boss`, its `serial`, and the `owner` and `ownerName`).",
  'peerless.slain':
    'A peerless master was slain (the `altar`, its kind as `boss`, and the `fighters` in its room); fifteen minutes later the altar is free again.',
  'peerless.failed':
    "A peerless master's ninety minutes ran out before it was slain: its fighters were put out (the `altar`, the `boss` and how many `fighters`).",
  'sa-peerless.queued':
    "From Stygian Abyss on: a party laid the four keys of an instanced lair while every copy of it was taken, and was queued (the `lair`, the `party`'s size and the `queue`'s length).",
  'sa-peerless.reserved':
    'A copy of an instanced lair was taken for a party: its moongate opens for a minute, or the queued party is asked (the `lair`, the `copy` from 0 and the `party` size).',
  'sa-peerless.awakened':
    "A lair's master woke in its copy, a minute after it was taken (the `lair`, the `copy`, the master's kind as `boss`, and how many `fighters` came in).",
  'sa-peerless.slain':
    "A lair's master was slain (the `lair`, the `copy`, its kind as `boss`, and the `fighters`): fifteen minutes later its copy is freed.",
  'sa-peerless.freed':
    'A copy of an instanced lair was freed, everyone in it put out (the `lair`, the `copy`, and `why`: empty, time, reset or removed); the next party queued is offered it.',
  'sa-peerless.egg':
    "A rare serpent egg, the key to Medusa's lair, was found in a serpent's nest (who, and `how`: by `hand` or by a `charmed` snake).",
  'sa.artifact':
    "From Stygian Abyss on: one who fought a Stygian Abyss boss (the Stygian Dragon, Medusa, the Slasher of Veils, Navrey) was given one of its artifacts (who, the artifact's key as `artifact`, the boss's kind as `boss`).",
  'paragon.artifact':
    "From Age of Shadows on: a player with a right to a paragon's loot was given one of the paragon artifacts (its key, as `artifact`).",
  'ml.artifact':
    "From Mondain's Legacy on: a player with a right to a named creature's loot was given one of the minor artifacts (its key, as `artifact`; the creature's kind, as `from`; `where` it was put: pack, bank or feet), or one was left in a peerless boss's body (`peerless` true, and the body, as `corpse`).",
  'virtues.changed':
    "Staff set a character's points in a virtue (`virtue`, `points` now, `was`, `why`: staff).",
  'humility.hunt':
    "From Time of Legends: a player's Humility Hunt began (`state` begun: seventy off every resistance, theirs and their pets'), was ended by speaking (`ending`: thirty seconds more), or was over (`over`).",
  'humility.embraced':
    'From Time of Legends: a player embraced a pet with Humility (`pet`), its Hit Point Regeneration raised by `regen` for twenty minutes.',
  'spirituality.shield':
    'From Time of Legends: a player embraced a player or pet (`on`) with Spirituality: `reduction` per cent off the harm of creatures until `pool` has got through, or twenty minutes pass.',
  'virtue.artifact':
    "From Mondain's Legacy on: a player who slew a creature in one of the seven dungeons was given one of the virtue artifacts (its key, as `artifact`; the creature's kind, as `from`; `where` it was put: pack, bank or feet), or staff gave one.",
  'item-sets.completed':
    "From Mondain's Legacy on: a player put on the last piece of an item set (its key, as `set`), which is now whole: its bonus is theirs and its pieces turn its colour.",
  'item-sets.broken':
    "From Mondain's Legacy on: a player took off a piece of a whole item set (its key, as `set`), or it went: the set's bonus is gone and its pieces have their own colours again.",
  'treasures-of-tokuno.artifact':
    'A player was given a minor treasure of Tokuno for a kill (its key, as `artifact`).',
  'treasures-of-tokuno.reward':
    'Ihara Soko gave a player a greater treasure of Tokuno for ten minor ones (its key, as `reward`).',
  'quests.accepted': 'A player accepted a quest (its key, as `quest`).',
  'quests.completed': 'A player finished a quest.',
  'quests.cancelled': 'A player cancelled a quest, or staff ended it.',
  'ml-quests.accepted':
    "From Mondain's Legacy on: a player accepted a quest (its key, as `quest`, and the kind of its giver, as `giver`).",
  'ml-quests.refused': "From Mondain's Legacy on: a player refused a quest offered them.",
  'ml-quests.resigned':
    "From Mondain's Legacy on: a player resigned a quest (`chain` true if they quit its whole chain).",
  'ml-quests.completed':
    "From Mondain's Legacy on: a player finished a quest, its rewards given (`rewarded` false if they refused them).",
  'ml-quests.failed':
    "From Mondain's Legacy on: one of a player's objectives failed: its time ran out, its delivery fell short, its escort was lost, or what it needed would not fit in their pack.",
  'new-haven.entered':
    "From Mondain's Legacy on: an apprentice of New Haven's came into their quest's area (`quest`, `skill`, `area`), where the skill comes two to four times as fast, and was shown the Accelerated Skillgain icon.",
  'new-haven.left':
    "From Mondain's Legacy on: an apprentice of New Haven's left their quest's area (`quest`, `skill`, `area`), and the icon was taken away.",
  'new-haven.apprenticed':
    "From Mondain's Legacy on: an apprentice of New Haven's raised the skill their quest asks to 50 (`quest`, `skill`): it goes back to its trainer for its reward.",
  'vvv.joined':
    'From High Seas on: a player joined Vice vs Virtue from their guild window (`guild`).',
  'vvv.resigning':
    'From High Seas on: a member began their three days of quitting Vice vs Virtue, or left their guild (`serial`, `name`, `until`).',
  'vvv.left':
    'From High Seas on: a member was out of Vice vs Virtue, their quitting done or by staff (`serial`, `name`, `why`).',
  'vvv.battle':
    'From High Seas on: a Vice vs Virtue battle began (`city`, `endsAt`); its guards are off while it lasts.',
  'vvv.ended':
    'From High Seas on: a Vice vs Virtue battle ended (`city`, `winner`, `sides` with their `score` and `silver`), its silver given out.',
  'vvv.scored':
    'From High Seas on: a side scored in a Vice vs Virtue battle (`how`: kill, assist, steal, vice, virtue, disarm or altar; `side`, its `score`).',
  'vvv.reward':
    'From High Seas on: a member bought a reward of a Silver Trader (`reward`, `cost` in silver).',
  'cleanup.points':
    "From High Seas on: someone's Clean Up Britannia points changed (`points`, `was`, `why`: turned in, reward, exchange or staff), in or out of the game.",
  'cleanup.exchanged':
    "From Endless Journey on (Publish 100): Clean Up Britannia points went into an account's exchange at the Britain Commons' stone (`account`, `deposited`) or out of it to a character (`withdrawn`), or staff set what it holds (`set`, `by`).",
  'cleanup.rewarded':
    'From High Seas on: a player took a Clean Up Britannia reward from a Cleanup Officer (`item` kind, `serial`, `points` spent).',
  'cleanup.discarded':
    'From High Seas on: a thing thrown in a trash barrel turned up in the Cavern of the Discarded on Ter Mur instead of being destroyed (`serial`, `graphic`, place).',
  'cleanup.steward':
    'From High Seas on: a Clean Up Britannia steward was placed, gave something to one who said its keyword, or was made a deed again (`what`: placed, gave or redeeded, its `id`).',
  'new-magincia.ticket':
    "From High Seas on: a player bought tickets for a New Magincia housing plot's lottery (`plot`, `map`, `tickets`, `gold`), from the bank.",
  'new-magincia.drawn':
    "From High Seas on: a housing plot's lottery was drawn (`plot`, `map`, `winner` serial, `name`, `tickets` sold): the winner may claim a writ of lease.",
  'new-magincia.claimed':
    'From High Seas on: a lottery winner claimed their writ of lease (`plot`, `map`).',
  'new-magincia.built':
    'From High Seas on: a house was placed on a New Magincia plot with its writ (`plot`, `map`), which is spent.',
  'new-magincia.freed':
    'From High Seas on: a New Magincia plot was let go to the usual rules of building (`plot`, `map`, `why`: expired, built or staff).',
  'magincia-bazaar.bid':
    'From High Seas on: a player bid for a New Magincia Bazaar stall (`stall`, or "next available"; `map`, `amount`), held from the bank.',
  'magincia-bazaar.won':
    "From High Seas on: a stall's auction was won (`stall`, `map`, `owner`, `name`, `amount`): a week's lease begins.",
  'magincia-bazaar.kept':
    "From High Seas on: a stall's renter kept it by their match bid (`stall`, `map`, `owner`, `matched`).",
  'magincia-bazaar.lost':
    "From High Seas on: a stall's lease ended (`stall`, `map`, `owner`): its broker went to the warehouse with what it held.",
  'magincia-bazaar.traded':
    "From High Seas on: a customer traded with a bazaar broker (`stall`, `map`, `side` buy or sell, `amount`, and the commodity's `graphic` or the `animal`).",
  'magincia-bazaar.claimed':
    'From High Seas on: a former renter took back from the warehouse what their broker had kept.',
  'city-loyalty.rating':
    "From High Seas on: a player's rating in a loyalty city changed (`city`, `rating` now, `was`): Commended to Venerated, Disfavored to Abhorred, Doubted to Denigrated or Unknown; `why` staff when staff set their love, hate or neutrality.",
  'city-loyalty.citizen':
    'From High Seas on: a player declared themselves the citizen of a loyalty city, or renounced it (`city`, `declared` true or false).',
  'city-loyalty.title':
    'From High Seas on: a citizen was given a title of their city (`city`, `title`: citizen to duke, bought from the bank), or a governor gave or took away one of their own (`governor` true, `title` its words or null).',
  'city-loyalty.nominated':
    "From High Seas on: a citizen nominated themselves for governor at their city's stone (`city`).",
  'city-loyalty.endorsed':
    'From High Seas on: a citizen endorsed a nominee for governor (`city`, `nominee` serial), who is then a candidate.',
  'city-loyalty.voted':
    "From High Seas on: a citizen voted in their city's election (`city`, `candidate` serial).",
  'city-loyalty.election':
    "From High Seas on: a loyalty city's election moved on (`city`, `stage`: nominating, voting, ended or cancelled; `month` it is for, or staff; once ended its `winner` serial and `name`, or null).",
  'city-loyalty.governor':
    "From High Seas on: a loyalty city's office changed (`city`): a governor took office (`governor` serial, `name`; `why` staff), left it (`governor` null, `was`, `why`: term, renounced, hated or staff), or a governor-elect was named (`elect` serial or null; `pending` when the seat waits for the King).",
  'city-loyalty.treasury':
    "From High Seas on: gold went into a loyalty city's treasury (`city`, `gold`, `treasury` now; `by` serial and `name` of who gave it), or staff set it (`why` staff), or from Time of Legends the Artisan Festival spent from it (`gold` below nought, `why` artisan festival).",
  'city-loyalty.trade-deal':
    "From High Seas on: a loyalty city's governor (or staff) made a trade deal with a guild, or ended one (`city`, `deal` or null).",
  'city-loyalty.donated':
    "From High Seas on: a player gave a city's herald something other than gold, kept for its governor (`city`, `item`).",
  'city-loyalty.banner':
    "From High Seas on: a citizen bought their city's banner from its guard captain (`city`), 250,000 from the bank to the treasury.",
  'city-loyalty.arrest':
    "From High Seas on: a player arrested a raider with a guardsman's rope (`raider` serial, `delivered` false), or brought one to a guard captain (`city`, `delivered` true) for 1,000 love.",
  'city-trades.order':
    'From High Seas on: a trade order was `taken` from a Minister of Trade (`origin`, `destination`, `distance`), `delivered` to the city named (`gold` to the treasury), `fenced` to Slim the Fence, `cancelled` or `expired`.',
  'city-trades.donated':
    "From High Seas on: a player gave a Minister of Trade's crate or hitching post what the city needs (`city`, `what`, `love` won).",
  'heritage.offered':
    "From Mondain's Legacy on: a player who had done a heritage giver's lessons said they were sure, and the race window was opened for them (`race` they would become).",
  'heritage.changed':
    "From Mondain's Legacy on: a player became an elf or a human by heritage (`race`, and the giver's kind as `by`), their lessons forgotten.",
  'flying.takeoff':
    'From Stygian Abyss on: a gargoyle took to the air (it may be brought down again in the two seconds it takes).',
  'flying.landed':
    'From Stygian Abyss on: a gargoyle came down out of the air, and why (`why`): `landed` by its own wish, `disrupted` while taking off, `knocked down` (a Dismount, a Riding Swipe, a bola), `died`, or brought down by `staff`.',
  'queens-loyalty.changed':
    "From Stygian Abyss on: a player's loyalty to the Gargoyle Queen changed (`points` now, `was`, `rank` now: Enemy, Friend, Citizen or Noble), and why (`why`): a `kill` or a `quest` on Ter Mur, the `start` a gargoyle is given, or `staff`.",
  'sacred-quest.completed':
    'From Stygian Abyss on: a player did the Sacred Quest at the Shrine of Singularity, or staff gave it them (`why`), and may now pass the guardians into the Stygian Abyss.',
  'sutek.mechanism':
    "From Stygian Abyss on: a player working Sutek's clockwork recipe began it, failed it in time or completed it (`outcome`: begun, failed or completed).",
  'sutek.pet':
    'From Stygian Abyss on: a tinker who has read the Mechanical Life Manual built a mechanical pet of a modified clockwork assembly (`pet`: leatherwolf, clockworkscorpion or vollem).',
  'tomb-of-kings.breath':
    "From Stygian Abyss on: a player quenched one of the Tomb of Kings' flames for two minutes (`flame`: `order` puts out the Serpent's Breath's energy, `chaos` its fire).",
  'tomb-of-kings.chamber':
    "From Stygian Abyss on: one of the Tomb of Kings' twelve chambers opened (`chamber`, and the `lever` that opens it), for ten to fifteen minutes.",
  'tomb-of-kings.arisen':
    "From Stygian Abyss on: the Arisen rose on the Holy City's road at midnight (`risen` true), or went at four.",
  'underworld.key':
    'From Stygian Abyss on: a player joined the three fragments into the Tripartite Key (`joined`), or used it to be let past the stone guardians into the Abyss (`used`).',
  'underworld.maze':
    "From Stygian Abyss on: a player solved the puzzle board beyond the Underworld's Maze of Death (`prize`, the kind it gave).",
  'underworld.navrey':
    "From Stygian Abyss on: Navrey Night-Eyes' three stone ruins were made hot at once and brought the roof down on her (`rain`), or she was slain (`slain`), to come back ten minutes later.",
  'underworld.puzzle':
    "From Stygian Abyss on: a player solved one of the Puzzle Room's boards (`board`: `circuit` or `cylinders`) and was given its `prize`.",
  'underworld.gem':
    "From Stygian Abyss on: a player's experimental gem was put right in every room of the Experimental Room, which opens its chest to them.",
  'sa-quests.trap':
    'From Stygian Abyss on: a player took a goblin floor trap apart with Remove Trap (`at`; `own` true for one a player had set, which gives no components).',
  'mini-champs.level':
    "From Stygian Abyss on: one of the Abyss's mini-champions (`champ`, its `name`) came to a new wave (`level`, from 1; its last is its Renowned).",
  'mini-champs.done':
    "From Stygian Abyss on: one of the Abyss's mini-champions (`champ`, its `name`) had its last wave slain; it begins again five minutes later.",
  'imbuing.imbued':
    'From Stygian Abyss on: an artificer imbued a thing at a soul forge (`item` its serial, `graphic`; `property` by key, as GET /api/imbuing names it, at `value`; the `chance` it had, from 0 to 1; and `timesImbued` now).',
  'imbuing.failed':
    'From Stygian Abyss on: an artificer tried to imbue a thing and failed, losing its basic ingredient (`item`, `graphic`, `property`, `value`, `chance`).',
  'imbuing.unravelled':
    'From Stygian Abyss on: an artificer unravelled a magic thing at a soul forge (`item` its serial, `graphic`, its `weight`) into an `ingredient` (magical residue, enchanted essence or a relic fragment), so many (`amount`).',
  'void-plague.evolved':
    "From Stygian Abyss on: one of the Void Plague's creatures on Ter Mur evolved (`from` and `to` by kind, along its `path`: killing, grouping or survival; the new one's `serial`, and where: `map`, `x`, `y`).",
  'loot-revamp.artifact':
    'From High Seas: the random item generator made a Major or Legendary Artifact (`serial`, `graphic`, `power`, the `budget` it had).',
  'loot-revamp.generated':
    "From High Seas: staff made a thing's loot anew (POST /api/items/loot: `serial`, `itemId`, `budget`, and what it is now: `power`, `powerName`, `prefix`, `suffix`, `drawbacks`, `weight`).",
  'runic-reforging.reforged':
    "From High Seas: an artificer reforged a thing with a runic tool by a soul forge (who; `serial`, `graphic`; the tool's `material`, the `options` chosen, the `prefix` and `suffix` it took by name or null, its `budget` and the `charges` spent).",
  'runic-reforging.combined':
    'From High Seas: an artificer combined two runic tools of a kind (who; the `tool` kept and its `uses` now).',
  'armour-refinement.crafted':
    'From High Seas: a grandmaster made a refinement component into an armour refinement (who; its `refinement`: kind, trade, armour, level; and the `changes` it makes).',
  'armour-refinement.refined':
    "From High Seas: someone refined a piece of armour (who; `serial`, `graphic`, and `refined`: what it adds to each resistance's most).",
  'armour-refinement.amalgamated':
    'From High Seas: someone upgraded a refinement component with the amalgamator (who; `serial`, its new `level`).',
  'armour-refinement.set':
    "From High Seas: staff set a piece of armour's refinement (POST /api/items/loot, refine: `serial`, `itemId`, `refined`).",
  'imbuing.reset':
    'From Stygian Abyss on: staff set how many times a thing has been imbued (`serial`, `itemId`, `times`; 0 clears its mark).',
  'collections.donated':
    "From Mondain's Legacy on: a player gave to a Community Collection (`collection`, on `map`): the `donation` by the client's number for it, how many (`amount`), the `points` it earned, and the collection's `total` and `tier` after.",
  'collections.tier':
    "From Mondain's Legacy on: a Community Collection (`collection`, on `map`) came to a `tier` (`rose` true) or fell back to one, and what stands at it was put up or taken down.",
  'collections.rewarded':
    "From Mondain's Legacy on: a player spent their `points` with a Community Collection (`collection`, on `map`) on a reward: an `item` (its kind, `serial` and `hue`) or a `title` by the client's number.",
  'collections.title':
    "From Mondain's Legacy on: a player chose the reward title they show (`title`, by the client's number), or none (null).",
  'humility.cloak':
    "From Mondain's Legacy on: a player walked into the Shrine of Humility with their own plain grey cloak, which became the Cloak of Humility (`serial`).",
  'boats.placed':
    "A ship was put on the water from its deed or dry docked form (`ship` its serial, `kind`, `owner`, and where: `map`, `x`, `y`); from High Seas a pirate's or a merchant's galleon too, with `npc` true and `owner` null (its captain comes aboard after: npc-ships.spawned).",
  'boats.docked':
    "A ship was dry docked (`ship`, `kind`, `owner`, `why`: docked; where it was): it is an item in its owner's pack again, or for a rowboat gone.",
  'boats.sunk':
    "A ship was taken off the water for good (`ship`, `kind`, `owner`, where it was, and `why`: decayed, abandoned, replaced by its owner's next rowboat, or by staff).",
  'boats.renamed': 'A ship was given a name, or had it taken away (`ship`, `name` or null, `by`).',
  'boats.piloted':
    "From High Seas on: someone took a ship's helm (`piloting` true) or let go of it (`ship`, `pilot` their serial).",
  'boats.damaged':
    'From High Seas on: a ship was harmed (`ship`, `amount`, its `hits` after, `by` the serial of whoever did it, or null).',
  'boats.repaired':
    'From High Seas on: a ship was given emergency repairs (`emergency` true) or mended for good (its `hits` after), by `by`.',
  'boats.painted':
    'From High Seas on: a galleon was painted, or had its paint taken off (`ship`, `by`, the `hue` it shows now).',
  'boats.access':
    "From High Seas on: a galleon's captain changed its security (`ship`, `by`, the `access` now).",
  'fishing.rare':
    'From High Seas on: a rare or legendary fish, crab or lobster was caught, on a pole or in a trap (`fish`, whether `legendary`, its `weight`, where: `map`, `x`, `y`; the fisher).',
  'fishing.pie': 'From High Seas on: someone ate a fish pie (`pie`, for `seconds`).',
  'fishing.trap':
    'From High Seas on: a lobster trap was thrown into the water (`trap`, `map`, `x`, `y`; its owner).',
  'fishing.trap-lost': 'From High Seas on: the sea took a lobster trap (`trap`, `owner`).',
  'fishing.wreck':
    "A wreck's chest was brought up from an SOS (`level`; from High Seas whether it was a ship's `strongbox`).",
  'taxidermy.trophy':
    'A taxidermist made a trophy deed of a beast or a fish (`trophy`, the creature or fish).',
  'sea-bosses.sought':
    'From High Seas on: the Oracle of the Sea found where Charybdis lies (`boss`, `map`, `x`, `y`).',
  'sea-bosses.summoned':
    'From High Seas on: a sea boss was called up (`boss`: osiredon, charydbis or corgul; where; who called it).',
  'sea-bosses.slain':
    'From High Seas on: a sea boss died (`boss`, where, how many `fighters` harmed it).',
  'sea-bosses.artifact':
    "From High Seas on: a sea boss's artifact or Corgul's handbook or sash was given (`boss`, `artifact`, to whom).",
  'sea-bosses.scroll':
    "From High Seas on: one of Corgul's soulbound gave its slayer (or their Justice protector) a scroll of transcendence (`facet`, `skill`, `value`, to whom).",
  'fishmongers.accepted':
    "From High Seas on: a fishmonger's order was accepted (`order`, `from` and `to` ports, its `lines`).",
  'fishmongers.completed':
    "From High Seas on: a fishmonger's order was delivered (`order`, its `points`, the `reputation` now).",
  'fishmongers.resigned':
    "From High Seas on: a fishmonger's order was given up, its crate destroyed (`order`).",
  'shame.crystals':
    'From High Seas on: crystals of Shame were spent for its points (`amount`, the `total` now; who).',
  'shame.points':
    "From High Seas on: staff set a character's Shame points (`serial`, `name`, `points`, `was`, `by`).",
  'shame.summoned':
    "From High Seas on: a Guardian's Altar of Shame called its guardian (`level` 1 to 3, the `guardian`, where; who paid).",
  'shame.slain':
    'From High Seas on: a guardian of Shame was slain (`level`, `guardian`, where, its `summoner`).',
  'shame.failed':
    'From High Seas on: a guardian of Shame was not slain within the hour, and is gone (`level`, `summoner`).',
  'shame.wall':
    'From High Seas on: a cave troll of Shame was slain and its wall fell for two minutes (`map`, `wall` 1 to 3).',
  'wrong.captured':
    "From High Seas on: someone was put back in Wrong's cell, by the demonic jailor (`jailor`) or by dying in the prison (who).",
  'wrong.stolen':
    "From High Seas on: what was stolen in Wrong was got away with: the treasure room's enchanted items carried out of the dungeon (`items`, `from`), or a stealable artifact (`artifact`).",
  'wrong.searched':
    "From High Seas on: a prisoner's bedroll in Wrong was searched (`tunnel`: whether it hid a mysterious tunnel; who).",
  'void-pool.started':
    'From High Seas on: a battle for the Void Pool began (`map`, the `army` Cora sent).',
  'void-pool.wave':
    'From High Seas on: a wave came for the Void Pool (`map`, `wave`, `stage`, how many `creatures`).',
  'void-pool.lost':
    "From High Seas on: the Void Pool's walls fell and the battle was lost (`map`, its last `wave`, the `army`, and the serials of those who `scored` in it).",
  'void-pool.points':
    "From High Seas on: Void Pool reward points were given at a battle's end (`map`, `points`, the `total` now; who), also when a battle the shard stopped in the middle of is paid as the scripts are read again, to characters out of the game too (then `serial` and `name` only), or staff set them (`serial`, `points`, `was`, `by`).",
  'void-pool.record':
    'From High Seas on: a battle for the Void Pool lasted more waves than any before on its facet (`map`, `wave`).',
  'void-pool.artifact':
    "From High Seas on: one of Covetous's artifacts was given, by a void creature or Cora (`artifact`; who).",
  'void-pool.reward':
    'From High Seas on: Vela gave a reward for Void Pool points (`reward`, its `material` if any, the `points` spent; who).',
  'void-pool.slain':
    'From High Seas on: Cora the sorceress was slain (`boss`, `map`, how many `fighters` harmed her).',
  'despise.orb': 'From High Seas on: a stone ankh of Despise gave a wisp orb (`side`; who).',
  'despise.bound':
    'From High Seas on: a wisp orb possessed a creature of Despise (`creature`, `serial`, its `power`; its owner).',
  'despise.released': 'From High Seas on: a wisp orb let its creature go (`owner`, `serial`).',
  'despise.power':
    'From High Seas on: a possessed creature reached a new power (`creature`, `serial`, `power`; its owner).',
  'despise.called':
    "From High Seas on: Despise's Call to Arms sounded for the stronger army (`side`, the `good` and `evil` armies' power).",
  'despise.battle':
    "From High Seas on: Despise's Final Battle began, the conscripted carried to the depths (`side` called, the `boss`, how many `players`).",
  'despise.slain':
    "From High Seas on: Despise's overlord was slain (`boss`, the `side` that fought him, how many `fighters`).",
  'despise.doom':
    "From High Seas on: Despise's overlord was not slain in time, and his Doom Spell slew those left in the depths (`side`).",
  'despise.artifact':
    "From High Seas on: one of the Final Battle's artifacts was given (`artifact`; who).",
  'despise.bought':
    'From High Seas on: the mysterious wisp sold something for Dungeon Crystal Points of Despise (`cost`, its `graphic`; who).',
  'exodus-encounter.raised':
    'From High Seas on: Clockwork Exodus was put in Ver Lor Reg (`serial`, where).',
  'exodus-encounter.slain':
    'From High Seas on: Clockwork Exodus died (where, how many `fighters`).',
  'exodus-encounter.returned':
    'From High Seas on: ten minutes after his death, everyone in Ver Lor Reg was sent to a shrine, and Clockwork Exodus is back.',
  'exodus-encounter.altar':
    'From High Seas on: a summoning tome was raised at a shrine (`shrine`, `map`; who).',
  'exodus-encounter.ritual':
    'From High Seas on: a party was carried to Clockwork Exodus by the ritual (`shrine`, `members`; the owner).',
  'exodus-encounter.artifact':
    "From High Seas on: one of Clockwork Exodus's artifacts was given (`artifact`; who).",
  'exodus-encounter.chest':
    "From High Seas on: one of the Exodus Dungeon's hidden supply caches was found (where; who).",
  'exodus-encounter.nexus':
    'From High Seas on: a Nexus was mended and gave a punch card (`nexus`; who).',
  'exploring-the-deep.step':
    "From High Seas on: a character's step of Exploring the Deep changed (`step`; who).",
  'exploring-the-deep.boss':
    "From High Seas on: one of Exploring the Deep's creatures came (`kind`, `map`, `x`, `y`).",
  'exploring-the-deep.salvaged':
    'From High Seas on: the special salvage hook brought something up (`what`: remains or creatures, a `count`; who).',
  'exploring-the-deep.shadowlord':
    "From High Seas on: the BMV Ararat's lever raised a Shadowlord (`name`; who).",
  'exploring-the-deep.artifact':
    "From High Seas on: one of the Shadowlord's artifacts was given (`artifact`; who).",
  'exploring-the-deep.title':
    'From High Seas on: the title Salvager of the Deep was granted (`title`; who).',
  'blackthorn-dungeon.invasion':
    "From High Seas on: an invasion began in Castle Blackthorn's dungeon (`map`, `city`, `invasion`).",
  'blackthorn-dungeon.wave':
    'From High Seas on: a wave of an invasion was raised (`map`, `city`, `invasion`, `wave`).',
  'blackthorn-dungeon.vulnerable':
    "From High Seas on: every captain of an invasion's wave fell, and its beacon may be attacked (`map`, `city`, `wave`).",
  'blackthorn-dungeon.ended':
    "From High Seas on: an invasion's beacon was destroyed (`map`, `city`, `invasion`, how many `found` a Minax artifact).",
  'blackthorn-dungeon.minax':
    'From High Seas on: a Minax artifact was given (`how`: kill, captain or beacon, `serial`, `graphic`; who).',
  'blackthorn-dungeon.turned-in':
    'From High Seas on: Minax artifacts were turned in to an Agent of the Crown (`points`; who).',
  'blackthorn-dungeon.reward':
    'From High Seas on: an Agent of the Crown gave a reward for Blackthorn points (`reward`, its `cost`; who).',
  'blackthorn-dungeon.pet':
    "From High Seas on: a pet in Trammel's Castle Blackthorn was stabled or sent out (`pet`, whether `stabled`).",
  'arenas.duel-started':
    'From High Seas on: a duel began in an arena (`arena`, `mode`: survival or team, whether `ranked`, the `duellists`).',
  'arenas.duel-ended':
    'From High Seas on: a duel ended (`arena`, `mode`, `ranked`, whether a `draw`, the `winners` and `losers`).',
  'arenas.title':
    'From High Seas on: a duellist earned an arena title of Publish 74 (`title`, its cliloc; who).',
  'arenas.raised':
    "From High Seas on: staff raised the arenas' stones, banners and managers (`arenas`, how many).",
  'arenas.lowered': 'From High Seas on: staff took arenas away (`arenas`, how many).',
  'fire-casino.chips':
    "From High Seas on: a player's Fire Casino chips changed: `bought` or `cashed` at a cashier for `gold`, or `set` by staff (the `chips` they hold now; who).",
  'fire-casino.played':
    'From High Seas on: a game of the Fire Casino was played (`game`: chuckles, hi-middle-low or dice-rider; the `bet`, what it was `on`, the `dice`, whether `won`, the chips `paid`, the `chips` held now; who).',
  'fire-casino.drink':
    "From High Seas on: a drinks girl gave a player a Fortune's Fire Grog (`waitress`; who).",
  'fire-casino.tip': 'From High Seas on: a player tipped a drinks girl (`waitress`, `gold`; who).',
  'fire-casino.placed':
    "From High Seas on: staff placed Fortune's Fire Casino (`things`, `spawners`).",
  'fire-casino.removed': "From High Seas on: staff took Fortune's Fire Casino away (`taken`).",
  'artisan-festival.began':
    "From Time of Legends on: the Artisan Festival came to a city, its million taken from the city's treasury (`city`, `name`, the `gold` taken, and where its tree stands: `map`, `x`, `y`).",
  'artisan-festival.unfunded':
    'From Time of Legends on: the Artisan Festival passed over a city whose treasury could not fund it (`city`, the `gold` it needs, the `treasury` it has).',
  'artisan-festival.turned-in':
    "From Time of Legends on: a player gave the festival's elf a finished bulk order (`city`, its banked `points`, the city's `total`, the order's `trade`; who).",
  'artisan-festival.grew':
    "From Time of Legends on: the festival's tree grew a stage (`city`, `treeStage`, `total` points; who gave the order that grew it).",
  'artisan-festival.drawn':
    "From Time of Legends on: a city's three days ended and the raffle was drawn (`city`, `treeStage`, how many `entrants`, the `winners` by `serial` and `name`).",
  'artisan-festival.claimed':
    "From Time of Legends on: a winner took their Special Gift from Santa's Gift Bag (`city`, the `reward`'s kind, its `graphic` and `year`; who).",
  'artisan-festival.ended':
    "From Time of Legends on: the Artisan Festival's round ended (`why`: every city visited, the festival is over, or staff).",
  'huntmaster.permit':
    'From High Seas on: a player bought a hunting permit from the Huntmaster (`permit`, `huntmaster`; who).',
  'huntmaster.documented':
    'From High Seas on: a hunting permit documented a kill (`species`, `measurement`, when `killed`, `location`; who).',
  'huntmaster.submitted':
    'From High Seas on: a kill was handed in to the Huntmaster (`species`, `measurement`, `killed`, `location`, and `record`: new, tie or short; who).',
  'huntmaster.month-ended':
    "From High Seas on: a month of the Huntmaster's Challenge ended (`month`, and the `winners`: each lead's `serial`, `name`, `species` and `measurement`).",
  'huntmaster.reward':
    "From High Seas on: a hunter spent a point on a Huntmaster's reward (`reward`; who).",
  'huntmaster.trophy':
    'From High Seas on: a taxidermy kit made a trophy of a hunting permit (`species`; who).',
  'treasures-of-doom.artifact':
    'From High Seas on: an Artifact of Doom was given (`serial`, `graphic`, `where` it went; who).',
  'treasures-of-doom.turned-in':
    'From High Seas on: Artifacts of Doom were handed to Carey for points (`points`; who).',
  'treasures-of-doom.reward':
    "From High Seas on: Carey gave one of the Treasures of Doom's rewards (`reward`, its `cost`; who).",
  'treasures-of-doom.placed':
    "From High Seas on: the Treasures of Doom's camp and monastery were placed (`made`).",
  'treasures-of-doom.removed':
    "From High Seas on: the Treasures of Doom's things were taken away (`taken`).",
  'kotl-city.artifact':
    'From Time of Legends on: an Artifact of the Kotl was given (`serial`, `graphic`, `where` it went; who).',
  'kotl-city.turned-in':
    'From Time of Legends on: Artifacts of the Kotl were handed to Hal for points (`points`; who).',
  'kotl-city.reward':
    "From Time of Legends on: Hal gave one of the Treasures of Kotl City's rewards (`reward`, its `cost`; who).",
  'kotl-city.placed': 'From Time of Legends on: Kotl City was laid (`made`, how many things).',
  'kotl-city.removed': "From Time of Legends on: Kotl City's things were taken away (`taken`).",
  'kotl-city.unsealed':
    "From Time of Legends on: Kotl City's circuit was done and the Time Room's door unsealed for five minutes (who).",
  'kotl-city.simulation':
    "From Time of Legends on: Kotl City's battle simulation began (`begun` true) or ended (`begun` false, at its `level`).",
  'sorcerers-dungeon.artifact':
    "From Time of Legends on: an Artifact of the Sorcerer's Dungeon was given (`serial`, `graphic`, `where` it went; who).",
  'sorcerers-dungeon.turned-in':
    "From Time of Legends on: Artifacts of the Sorcerer's Dungeon were handed in for points (`points`; who).",
  'sorcerers-dungeon.reward':
    "From Time of Legends on: one of the Treasures of the Sorcerer's Dungeon's rewards was given (`reward`, its `cost`; who).",
  'sorcerers-dungeon.room':
    "From Time of Legends on: a room of the Sorcerer's Dungeon woke (`index`, its `boss`).",
  'sorcerers-dungeon.leader': "From Time of Legends on: a room's leader stood (`boss`, `serial`).",
  'sorcerers-dungeon.leader-slain':
    "From Time of Legends on: a room's leader was killed, and the `next` room's waits (`boss`, `next`).",
  'sorcerers-dungeon.placed':
    "From Time of Legends on: the Treasures of the Sorcerer's Dungeon were placed (`made`, `held`).",
  'sorcerers-dungeon.removed':
    "From Time of Legends on: the Treasures of the Sorcerer's Dungeon were taken away (`taken`).",
  'veterinarians.resurrected':
    "From Stygian Abyss on: a veterinarian raised a pet's ghost for its `fee` from the bank (`pet`, its name; who), or from Time of Legends a broken automaton for nothing.",
  'kotl-automatons.activated':
    'From Time of Legends on: a grandmaster tinker brought a Kotl automaton head to life (`automaton`, its `kind`; who).',
  'kotl-automatons.broken':
    'From Time of Legends on: an automaton pet fell and its broken head went to its owner (`name`, `kind`, `head`; the owner).',
  'kotl-automatons.repaired':
    'From Time of Legends on: an owner mended their broken automaton (`automaton`, its `kind`; who).',
  'vendor-search.searched':
    'From High Seas on: a player searched the vendors (`criteria`, how many were `found`; who).',
  'vendor-search.map':
    'From High Seas on: a player made a vendor map (`map`, `vendor`, `item`, `price`; who).',
  'vendor-search.teleported':
    'From High Seas on: a vendor map took a player to its vendor for 1,000 gold (`vendor`, `item`, `from`, `to`, `cost`; who).',
  'vendor-search.returned': 'From High Seas on: a vendor map took a player back (`to`; who).',
  'bulk-orders.bribed':
    'From High Seas on: a player bribed a vendor to better an empty bulk order deed (`vendor`, `trade`, `deed`, the gold `amount`, the `change`: exceptional, amount or material; who).',
  'bulk-orders.banked':
    "From Time of Legends on: a player banked a bulk order's points (`trade`, the `points` banked, the trade's `banked` now; who).",
  'bulk-orders.reward':
    "From Time of Legends on: a player took a reward of a trade's bulk orders (`trade`, the `reward` by its cliloc, the `item` made, its `points`, `from`: turn-in or banked; who).",
  'bulk-orders.automaton':
    'From Time of Legends on: a grandmaster tinker made a blackrock automaton head their bonded pet (`automaton`; who).',
  'bulk-orders.scrutiny':
    "From High Seas on: a vendor bribed too often came under the Guild's scrutiny and takes no bribes `until` then (`vendor`, `name`).",
  'honesty.returned':
    "From High Seas on: a lost item was returned (`to`: a box, the owner's home town's box or the owner; the `town`, the Honesty `points` and `path` now, the `owner`; who).",
  'honesty.generated': 'From High Seas on: lost items were laid about the land (`made`).',
  'sea-market.unloaded':
    "From High Seas on: a Sea Market dockmaster unloaded a ship's hold into a shipping crate (`ship`, `owner`, `crate`, `items`), for 2,500 gold.",
  'cannons.placed':
    'From High Seas on: a ship cannon was put on a weapon pad of a galleon (`cannon`, `ship`, `size`, `by`); or, for a ship armed by staff or as an NPC ship is, so many (`count`, `by` null).',
  'cannons.fired':
    'From High Seas on: a ship cannon was fired (`cannon`, `ship`, `by` or null, the `ammo`), and what its shot was bound for (`struck`: the `ships` and `beings` in the first rank it found, at `distance` tiles; null for a shot that found nothing).',
  'cannons.hit':
    "From High Seas on: a cannon's shot struck a ship (`ship`, `by` or null, the `cannon`, the `ammo`, and the `damage` to its hull; boats.damaged follows).",
  'cannons.destroyed':
    'From High Seas on: a ship cannon was worn or shot to nothing (`cannon`, `ship`, `by` or null).',
  'cannons.dismantled':
    'From High Seas on: an officer dismantled a ship cannon into its deed (`cannon`, `ship`, `by`).',
  'cannons.repaired':
    'From High Seas on: a ship cannon was mended with iron ingots (`cannon`, `ship`, `by`, its `hits` after, of 100).',
  'cannons.niter':
    'From High Seas on: a miner uncovered a niter deposit, to be mined for saltpeter (`by`, `deposit`, its `size`: Small to Gigantic).',
  'npc-ships.spawned':
    "From High Seas on: a pirate's or a merchant's ship was put out (`ship`, `sort`, the `zone` or null for staff's spot, its `kind` by deed, its `captain`, how many `crew`, a pirate's `bounty`, the `map`); boats.placed comes before it, with `npc` true.",
  'npc-ships.sunk':
    "From High Seas on: a pirate's or a merchant's ship went down with its crew (`ship`, `sort`, `why`: decayed, fifteen minutes after its captain; staff; sunk by other means).",
  'npc-ships.captainKilled':
    "From High Seas on: a pirate's or a merchant's captain died (`ship`, `sort`, `captain`, his `bounty` or null).",
  'npc-ships.certificate':
    "From High Seas on: one on the bounty quest with a right to a dead pirate captain's loot was given his death certificate (`by`, `ship`, `captain`).",
  'npc-ships.accepted':
    "From High Seas on: a player took the Sea Market officer's bounty quest (`by`, their galleon `ship`, where the binding pole stands).",
  'npc-ships.bound':
    "From High Seas on: a pirate captain was tied up with a binding rope, to be bound at the hunter's pole (`by`, `captain`, his `ship`, his `bounty`).",
  'npc-ships.rewarded':
    'From High Seas on: the officer paid a bounty (`by`, the `total`, `each` share, how many `helpers`, whether `captured` alive).',
  'npc-ships.orcShip':
    "From High Seas on: eight parts of an Orc ship's ruined plans were put together into its deed (`by`).",
  'trade.completed': 'Two players finished a secure trade: who gave how many things.',
  'treasure.dug':
    'A player dug up the chest a treasure map led to (`level`, and where: `map`, `x`, `y`; any facet from Stygian Abyss on; from Endless Journey `level` is of the five, 1 Stash to 5 Trove).',
  'treasure.disarmed':
    "From Endless Journey: a player's Remove Trap took apart a treasure chest's trap (`chest`, its `level`).",
  'treasure.guardian':
    "From Endless Journey: a failed try at a treasure chest's trap brought up an Ancient Chest Guardian (`chest`, the `guardian`, its `kind`).",
  'treasure.grubber':
    "From Endless Journey: a treasure chest's lock was picked after a failed try, and a grubber made off with a piece of its loot (`chest`, the `grubber`, what it `took` or null).",
  'treasure-maps.converted':
    "A world come to Endless Journey had its treasure maps converted to Publish 105's five levels, each with a profession drawn (`maps`, how many).",
  'treasure-artifacts.pardon':
    "From Stygian Abyss on: a player used a forged pardon, a treasure chest's find of Publish 67, and has a murder fewer (`murders`, their long count now).",
  'alacrity.read':
    "From Stygian Abyss on: a player read a scroll of alacrity, and learns its `skill` quickly until `until` (the world's clock, in milliseconds).",
  'escort.taken':
    "A player took an escort (a townsperson, or a prisoner freed from a camp), bound for a town or a dungeon; or, from Mondain's Legacy on, set out with a quest giver who is an escort (`quest` true), bound for its region.",
  'escort.arrived':
    "An escort was brought to where it was bound: it paid its escort (gold), who gained in Compassion; a quest's escort (`quest` true) pays nothing itself, its quest giving what it gives.",
  'escort.abandoned': 'A player abandoned the escort they were taking.',
  'hireling.hired': 'A player hired a hireling: the gold given, and its pay a day.',
  'hireling.left': 'A hireling went, its pay run out.',
  'camp.raised': 'A brigand, orc, lizardman or rat camp was raised, with a prisoner in it.',
  'treasure-chest.opened':
    "A dungeon's treasure chest was first opened, its lock picked or unlocked (`serial`, its `kind` and `level`, `map`, `x`, `y`, and who opened it: `by`, `name`); it is gone two to six minutes later.",
  'news.added': "Staff set news for the town criers to cry: every crier's, or a town's (town).",
  'news.removed': "A piece of the town criers' news was taken away.",
  'town-cryer.posted':
    "From Endless Journey on: something was posted in the Town Cryer (`section`: em, city, guild or greeting; `id`, `title`, a city's `city`, a guild's `guild` and `event`, `by`).",
  'town-cryer.changed':
    'From Endless Journey on: something posted in the Town Cryer was changed (as town-cryer.posted).',
  'town-cryer.removed':
    'From Endless Journey on: something posted in the Town Cryer went (`section`, `id`, `title`, `why`: expired or removed, and `by` whom).',
  'town-cryer.barred':
    'From Endless Journey on: staff barred a guild from posting in the Town Cryer, taking its notice away, or let it post again (`guild`, `name`, `barred`, `by`).',
  'britain-commons.placed':
    "From Endless Journey on: Britain Commons' people were placed (`made`).",
  'britain-commons.removed':
    "From Endless Journey on: Britain Commons' people were taken away (`taken`).",
  'town-cryer-quests.placed':
    "From Endless Journey on: the Town Cryer quests' givers, the would-be paladin's remains and Bennet Yardley's corpse were placed (`made`).",
  'town-cryer-quests.removed':
    "From Endless Journey on: the Town Cryer quests' people and things were taken away (`taken`).",
  'town-cryer-quests.potion':
    "From Endless Journey on: someone on A Forced Sacrifice drank the mysterious potion, turning Cora's mana drain aside for three days (who).",
  'khaldun-revenants.raised':
    'A player murdered another in Khaldun, and a revenant rose at the body to hunt the murderer, one at a time, gone when the murderer dies, after ten minutes or at a restart (`revenant`, its serial; the `victim`; who: the murderer).',
  'treasures-of-khaldun.artifact':
    'From Endless Journey on: an Artifact of the Cult was given (`serial`, `graphic`, `where` it went; who).',
  'treasures-of-khaldun.turned-in':
    'From Endless Journey on: Artifacts of the Cult were handed to the Researcher for points (`points`; who).',
  'treasures-of-khaldun.reward':
    "From Endless Journey on: the Researcher gave one of the Treasures of Khaldun's rewards (`reward`, its `cost`; who).",
  'treasures-of-khaldun.meteorite':
    'From Endless Journey on: a rough meteorite was found with a Caddellite harvest (`how`: mining, lumberjacking or fishing; who).',
  'treasures-of-khaldun.chest':
    'From Endless Journey on: a hidden chest of Khaldun was opened, to go five minutes on (`serial`, `map`).',
  'treasures-of-khaldun.placed':
    "From Endless Journey on: the Treasures of Khaldun's people, Khal Ankur's spawns and the hidden chests were placed (`made`).",
  'treasures-of-khaldun.removed':
    "From Endless Journey on: the Treasures of Khaldun's things were taken away (`taken`).",
  'astronomy.charted':
    'From Endless Journey on: a player charted a constellation seen through a telescope onto a star chart (`constellation`, its number).',
  'astronomy.named':
    "From Endless Journey on: a player named a star chart's constellation (`constellation`, `name`).",
  'astronomy.discovered':
    'From Endless Journey on: Willebrord the Astronomer recorded a discovery in the constellation ledger (`constellation`, `name`, the `astronomer` who charted it), giving the telescope recipe and the Astronomer title deed to whoever handed him the chart.',
  'astronomy.forgotten':
    'From Endless Journey on: staff took a discovery out of the constellation ledger (`constellation`).',
  'astronomy.reset':
    'From Endless Journey on: staff made the constellations afresh and emptied the ledger (`made`).',
  'astronomy.placed':
    "From Endless Journey on: Willebrord's tent by the Moonglow Telescope was placed, with him, its telescope, orrery, ledger and primer (`made`).",
  'astronomy.removed': "From Endless Journey on: Willebrord's tent was taken away (`taken`).",
  'krampus-encounter.sighted':
    'From Endless Journey on: Krampus was sighted on a trade route, to come five minutes on (`map`, `x`, `y`); the traders carrying orders are told.',
  'krampus-encounter.came':
    'From Endless Journey on: Krampus came, with his guardians and two frost drakes (`serial`, `map`, `x`, `y`).',
  'krampus-encounter.fell':
    "From Endless Journey on: the encounter's Krampus fell (`serial`); the traders with a right to his loot were rewarded, and the orders are counted afresh.",
  'krampus-encounter.gone':
    'From Endless Journey on: Krampus went unbeaten, after two hours with nobody to fight or taken away by staff (`serial`).',
  'krampus-encounter.reward':
    "From Endless Journey on: a player was given one of Krampus's rewards (`reward`: its key).",
  'forsaken-foes.soul':
    "From Endless Journey on, while Forsaken Foes runs: a Soulbound creature's soul was caught in a player's ethereal soulbinder (`binder`, `from`: its kind, `soul` taken, `held` now).",
  'forsaken-foes.cleansed':
    "From Endless Journey on: a player's filled soulbinder was cleansed at the Ethereal Soulcleanser (`silver` given, `total` held).",
  'forsaken-foes.reward':
    "From Endless Journey on: a player bought one of the Fellowship Shop's rewards, or staff gave one (`reward`: its key, `cost` in silver).",
  'forsaken-foes.sand':
    'From Endless Journey on: a player bought a commodity deed of ethereal sand from the Mining Cooperative (`amount`, `cost`).',
  'forsaken-foes.shipment':
    "From Endless Journey on: Corgul fell and showered his ethereal sand (`map`, `x`, `y`); the Mining Cooperative's limits begin afresh.",
  'forsaken-foes.crab':
    'From Endless Journey on: a player redeemed a Hungry Coconut Crab Statuette for a tame crab (`pet`).',
  'forsaken-foes.placed':
    'From Endless Journey on: the Fellowship Adept and Ethereal Soulcleanser were placed in East Britain (`maps`), as Forsaken Foes began to run.',
  'forsaken-foes.removed':
    'From Endless Journey on: the Fellowship was taken away (`taken`), as Forsaken Foes stopped running or by staff.',
  'aquariums.placed':
    "From Mondain's Legacy on: an aquarium was placed from its deed (`aquarium`, `house`).",
  'aquariums.evaluated':
    "From Mondain's Legacy on: an aquarium's day came (`aquarium`, `food` and `water` states, `live` creatures).",
  'aquariums.hatched':
    "From Mondain's Legacy on: a creature hatched in an aquarium (`aquarium`, `creature`).",
  'aquariums.died':
    "From Mondain's Legacy on: creatures died in an aquarium (`aquarium`, `count`).",
  'aquariums.reward':
    "From Mondain's Legacy on: a player collected an aquarium's reward (`aquarium`, `reward`).",
  'aquariums.caught':
    "From Mondain's Legacy on: a player caught a creature with an aquarium net (`creature`; `ancient` for an ancient net, from Endless Journey; `bowl` if it went into a fish bowl).",
  'house.container.relocated':
    'From Endless Journey on: a secure container was moved within its house by Relocate Container and released (`house`, `container`, `x`, `y`).',
  'luna-trash-can.placed':
    "From Endless Journey on: the Luna bank's trash can was placed (`serial`, `map`, `x`, `y`, `z`).",
  'jolly-roger.placed':
    "From Endless Journey on: Jolly Roger's wreck, Iver's Rounding, Sherry's lutes, Castle Sallé Dacil and the Well of Souls were placed (`made`).",
  'jolly-roger.removed':
    "From Endless Journey on: Jolly Roger's things and people were taken away (`taken`).",
  'jolly-roger.laid':
    'From Endless Journey on: a mysterious fragment sank into its shrine (`map`, `shrine`, `fragments`: how many are laid there now, and who laid it).',
  'jolly-roger.battle':
    'From Endless Journey on: an army of the Fellowship came to a shrine (`map`, `shrine`, `masters`: each master’s army).',
  'jolly-roger.bested':
    'From Endless Journey on: a shrine master fell (`map`, `shrine`, `army`, `players`: those credited with it, each given Fellowship artifacts).',
  'jolly-roger.won':
    'From Endless Journey on: a shrine battle’s last master fell (`map`, `shrine`).',
  'jolly-roger.ended':
    'From Endless Journey on: a shrine battle was ended unwon, by staff or with its masters gone some other way (`map`, `shrine`).',
  'jolly-roger.title':
    "From Endless Journey on: a player's shrine battle virtue title changed or came back (`title`: the shrine).",
  'jolly-roger.renounced':
    'From Endless Journey on: a player renounced their virtue title at the Chaos Shrine.',
  'jolly-roger.tabard':
    'From Endless Journey on: a player claimed the Tabard of Virtue (`shrine`).',
  'jolly-roger.converted':
    "From Endless Journey on: a player's Tabard of Virtue took on a Hawkwind's Robe's properties.",
  'jolly-roger.cloak': 'From Endless Journey on: a player was given the Cloak of the Virtuous.',
  'jolly-roger.music':
    'From Endless Journey on: a player was given the Sheet Music for Stones from Sherry’s strongbox, or tuned a lute to it (`tuned`).',
  'jolly-roger.blessed':
    "From Endless Journey on: a player's Fellowship medallion took the Forgotten King's blessing, playing Stones at noon in Castle Sallé Dacil.",
  'going-gumshoe.placed':
    "From Endless Journey on: Going Gumshoe's people, headstones, trap doors and hidden caches were placed (`made`).",
  'going-gumshoe.removed':
    "From Endless Journey on: Going Gumshoe's things were taken away (`taken`).",
  'account-vaults.placed':
    'From Endless Journey on: the account vaults and their managers were placed (`placed`).',
  'account-vaults.rented':
    'From Endless Journey on: a vault was rented (`account`, `vault`, `location`, `index`, `paid`; who, or `by` staff).',
  'account-vaults.deposited':
    'From Endless Journey on: something was put in a vault (`vault`, `item`), or gold in its rent account (`vault`, `gold`, its `balance`; who).',
  'account-vaults.withdrawn':
    "From Endless Journey on: gold was taken from a vault's rent account (`vault`, `gold`, its `balance`; who).",
  'account-vaults.charged':
    "From Endless Journey on: a vault's rent was paid, from a vault token or its rent account (`account`, `vault`, `paid`, `balance`, `rentDue`).",
  'account-vaults.past-due':
    "From Endless Journey on: a vault's rent could not be paid; its contents are lost `until` then unless claimed (`account`, `vault`).",
  'account-vaults.claimed':
    'From Endless Journey on: a vault was emptied into a chest for its renter and freed (`account`, `vault`, `location`, `chest`; who).',
  'account-vaults.auctioned':
    "From Endless Journey on: an unpaid vault's contents went to the auction gazebo (`account`, `vault`, `location`, how many `items`, the `safe`, or null).",
  'account-vaults.prize':
    "From Endless Journey on: an auction's winner claimed a vault's contents (`safe`, `chest`; `stored` when put by for them; who).",
  'account-vaults.lost':
    "From Endless Journey on: an auctioned vault's contents went unclaimed and were lost (`safe` or `chest`, `why`).",
  'account-vaults.token':
    'From Endless Journey on: an account was given vault tokens (`account`, its `tokens`; who, or `by` staff).',
  'account-vaults.freed':
    "From Endless Journey on: staff freed a vault, what it held to the account's bank (`account`, `vault`, `by`).",
  'anvil-of-artifacts.set':
    "From Endless Journey on: a player set an Anvil of Artifacts' bonus resists for their next exceptional or runic armour (`anvil`, the `exceptional` and `runic` resists; who).",
  'anvil-of-artifacts.used':
    "From Endless Journey on: an Anvil of Artifacts' bonus went on a piece of armour made (`runic`; who).",
  'transmogrification.done':
    "From Endless Journey on: a Transmogrification Potion moved one item's properties to another (`slot`, `from`, `to`; who).",
  'store-items.produced':
    "From Endless Journey on: a stable or farm set's animal or pail gave its yield (`thing`, `what`: cow, chicken or milk; who).",
  'store-items.capybara':
    'From Endless Journey on: a capybara statuette was broken for a bonded capybara (`capybara`; who).',
  'books-of-lore.given':
    "From Endless Journey on: staff gave a player a story's pages of lore (`story`, `pages`) or a Book of Lore (`book`) (who).",
  'books-of-lore.page':
    'From Endless Journey on: a page of lore was put in a Book of Lore (`book`, `story`, `page`; who).',
  'starter-pack.redeemed':
    'From Endless Journey on: a player used a Deluxe Starter Pack and was given its atlases, spellbooks and tokens and 100,000 gold, all bound to their account (the character, `account`).',
  'starter-pack.collection-points':
    "From Endless Journey on: a player used the Deluxe Starter Pack's Community Collection token on a collection (the character, `collection`, `points`).",
  'dish-best-served-cold.placed':
    "From High Seas on: Salis the Ophidian Cook's spawners were put in the Lost Lands' temple (`spawners`).",
  'dish-best-served-cold.removed':
    "From High Seas on: Salis the Ophidian Cook's spawners were taken away, and her with them (`spawners`).",
  'hair.styled': 'A hair stylist gave a player a new style of hair or beard, paid from their bank.',
  'sphynx.fortune':
    "The Sphynx read a player's fortune: what it changes for a day (what) and by how much (value).",
};

const KEEP_EVENTS = 1000;

interface Listening {
  readonly after: number;
  readonly types: readonly string[];
}

export class EventBus {
  private readonly kept: GameEvent[] = [];
  /** Each listener, with the last event there was as it began listening, and the types it listens for. */
  private readonly listeners = new Map<(event: GameEvent) => void, Listening>();
  /** The listeners for each type announced so far, in the order they began: gathered afresh as any comes or goes. */
  private readonly byType = new Map<string, [(event: GameEvent) => void, Listening][]>();
  private readonly queued: GameEvent[] = [];
  private nextId = 1;
  /** Measures what each event's listeners take, under "event <type>" (the server's profiler). */
  measure: (<T>(label: string, run: () => T) => T) | undefined;

  /** Announces an event. `time` is for one that happened elsewhere first: a shard's, passed on by the login service. */
  emit(type: string, data: Record<string, unknown> = {}, time = new Date().toISOString()): void {
    const event: GameEvent = { id: this.nextId++, time, type, data };
    this.kept.push(event);
    if (this.kept.length > KEEP_EVENTS) this.kept.shift();
    this.queued.push(event);
    if (this.queued.length > 1) return;
    try {
      for (let index = 0; index < this.queued.length; index++) {
        const next = this.queued[index]!;
        const measure = this.measure;
        for (const [listener, listening] of this.listenersFor(next.type)) {
          // One that stopped listening while this was being told is told no more.
          if (next.id <= listening.after || this.listeners.get(listener) !== listening) continue;
          try {
            if (measure) measure(`event ${next.type}`, () => listener(next));
            else listener(next);
          } catch {
            // A listener's trouble is its own.
          }
        }
      }
    } finally {
      this.queued.length = 0;
    }
  }

  /**
   * Calls `listener` for every event from now on, or for those of some types (see `matchesType`).
   * Returns the way to stop.
   */
  subscribe(listener: (event: GameEvent) => void, types: readonly string[] = ['*']): () => void {
    if (!this.listeners.has(listener)) {
      this.listeners.set(listener, { after: this.lastId, types });
      this.byType.clear();
    }
    return () => {
      if (this.listeners.delete(listener)) this.byType.clear();
    };
  }

  private listenersFor(type: string): [(event: GameEvent) => void, Listening][] {
    let those = this.byType.get(type);
    if (!those) {
      those = [...this.listeners].filter(([, { types }]) => matchesType(type, types));
      this.byType.set(type, those);
    }
    return those;
  }

  /** The kept events that came after the one with this id, oldest first. */
  since(id: number): GameEvent[] {
    return this.kept.filter((event) => event.id > id);
  }

  get lastId(): number {
    return this.nextId - 1;
  }
}

/**
 * Whether an event type is wanted by a list of patterns: an exact type,
 * "player.*" for everything under a prefix, or "*" for everything.
 */
export function matchesType(type: string, patterns: readonly string[]): boolean {
  return patterns.some(
    (p) => p === '*' || p === type || (p.endsWith('.*') && type.startsWith(p.slice(0, -1))),
  );
}

/** A mobile as events describe it. */
export function who(mobile: {
  serial: number;
  name: string;
  map: number;
  x: number;
  y: number;
  npc?: unknown;
}): Record<string, unknown> {
  return {
    serial: mobile.serial,
    name: mobile.name,
    player: mobile.npc === undefined,
    map: mobile.map,
    x: mobile.x,
    y: mobile.y,
  };
}
