import { ProtocolChange, supports, type PacketReader } from '@uojs/protocol';
import { dressNewCharacter, outfitIfBare } from '../../world/inventory.ts';
import { who } from '../../events.ts';
import { plainAddress } from '../../accounts/security.ts';
import {
  configuredStartCity,
  GARGOYLE_START_CITY,
  startCitiesNow,
} from '../../world/definitions.ts';
import { disrupt, reveal } from '../../world/hiding.ts';
import { sendStatus } from '../../world/status.ts';
import { carryLimit, stepCost } from '../../world/weight.ts';
import { skillList, stamUpdate } from '../outgoing/combat.ts';
import { Mobile, type CharacterRecord, type Race } from '../../world/mobile.ts';
import { announceArrival, showMobile } from '../../world/presence.ts';
import { Layer } from '../../world/item.ts';
import type { NewCharacter, World } from '../../world/world.ts';
import { beardFits, hairFits, hairHueOfRace, skinOfRace } from '../../world/race.ts';
import { SKILL_COUNT, Skill } from '../../world/skills.ts';
import { ProtocolError, type Connection, type HandlerEntry } from '../connection.ts';
import {
  DeleteRefusal,
  Popup,
  characterListUpdate,
  deleteRefused,
  popupMessage,
  supportedFeatures,
} from '../outgoing/login.ts';
import * as out from '../outgoing/world.ts';
import { characterNames, featuresFor } from './login.ts';
import { atLeast, type EraKey } from '../../world/eras.ts';
import { attachMovement, stepMs } from './movement.ts';
import { rejoin } from '../../world/departure.ts';
import { checkLight } from '../../world/light.ts';
import { checkSeason } from '../../world/season.ts';
import { acceptableName, REFUSED_NAME } from '../../accounts/name-rules.ts';

const NAME_PATTERN = /^[A-Za-z][A-Za-z '.-]{1,15}$/;

/** Sends the packets that take the client from the character list into the world. */
export function enterWorld(conn: Connection, character: CharacterRecord): void {
  const { ctx } = conn;
  // Still in the world, lingering since their connection closed: they are picked up where they stand (world/departure.ts).
  const lingering = rejoin(ctx, character.serial);
  if (!lingering) outfitIfBare(ctx.world, character);

  const mobile = lingering ?? new Mobile(character);
  mobile.client = conn;
  mobile.moveSequence = 0;
  mobile.staleSteps = 0;
  mobile.accessLevel = ctx.roles.levelOf(conn.account?.username ?? '');
  attachMovement(ctx.world, mobile, undefined, (running) => {
    // Held by a spell, or in the middle of casting one, nobody takes a step.
    if (mobile.paralyzed || (mobile.castTimer && !mobile.castStarted?.walking))
      return 'You are frozen and can not move.';
    // A step ends a trance; and a hider's step, unless Stealth has earned it and it is taken at a walk, gives them away.
    disrupt(ctx.world, mobile);
    // A rider cannot creep: any step on a mount gives a hider away.
    const mounted = ctx.world.items.equippedOn(mobile.serial, Layer.mount) !== undefined;
    if (mobile.hidden && mobile.accessLevel === 0) {
      // From Samurai Empire on (ServUO's PlayerMobile.OnMove): one on foot with 25 Stealth may run, at two steps' cost, and
      // once the steps earned are spent a step at a walk tries Stealth again instead of giving them away.
      if (atLeast(ctx.world.era, 'se')) {
        if (mounted || (mobile.skills[Skill.stealth] ?? 0) < 250) reveal(ctx.world, mobile);
        else if (running) {
          if ((mobile.stealthSteps -= 2) <= 0) reveal(ctx.world, mobile);
        } else if (mobile.stealthSteps-- <= 0) ctx.skills.scripted?.(mobile, Skill.stealth);
      } else if (mobile.stealthSteps-- <= 0 || running || mounted) reveal(ctx.world, mobile);
    }
    const cost = stepCost(mobile, running, mounted, ctx.world.era, carryLimit(ctx.world, mobile));
    if (cost.stam !== mobile.stam) {
      mobile.stam = cost.stam;
      conn.send(stamUpdate(mobile));
      ctx.combat.recover(mobile);
    }
    if (!cost.refused) mobile.movingUntil = ctx.loop.now() + stepMs(ctx.world, mobile, running);
    return cost.refused;
  });
  if (!lingering) ctx.world.add(mobile);
  conn.mobile = mobile;
  conn.enterGame();
  // When the account was last in the game here: what an idle account's lapse is counted from.
  if (conn.account) ctx.accounts.seen(conn.account);
  // What the game gives them as they come in reaches their client with the rest, below.
  // Packets sent by `player.enter` listeners (gumps, buff icons, login notices) are held until
  // after LoginComplete (0x55), because ClassicUO unloads LoginScene and clears open gumps there.
  mobile.entering = true;
  const afterLogin: Buffer[] = [];
  conn.deferOutgoing(afterLogin);
  try {
    ctx.world.events.emit('player.enter', {
      ...who(mobile),
      account: conn.account?.username ?? '',
      address: plainAddress(conn.remoteAddress),
      ...(lingering ? { rejoined: true } : {}),
    });
  } finally {
    conn.deferOutgoing(undefined);
  }
  if (conn.isClosed) {
    mobile.entering = false;
    return;
  }

  conn.send(out.loginConfirm(mobile, ctx.world.map(mobile.map)));
  conn.send(out.mapChange(mobile.map));
  conn.send(out.mapPatches(ctx.world.mapPatches));
  checkSeason(ctx.world, mobile, true);
  conn.send(supportedFeatures(featuresFor(conn), conn.version));
  conn.send(out.mobileUpdate(mobile));
  // How light it is for them: the hour, or the dark of a dungeon, and their own sight in it.
  checkLight(ctx.world, mobile, true);
  mobile.enteredAt = ctx.loop.now();
  // One who never left is still known to the law as they were.
  if (!lingering) ctx.world.law.entered(mobile);
  // Someone who logged out hurt, tired or drained goes on recovering from where they left off.
  ctx.combat.recover(mobile);
  // Someone who logs in dead is a ghost, and a ghost wears a shroud.
  ctx.corpses.dressGhost(mobile);
  mobile.entering = false;
  showMobile(ctx.world, mobile, mobile);
  sendStatus(ctx.world, mobile);
  conn.send(out.warMode(mobile.warMode));
  conn.send(out.loginComplete());
  conn.send(out.currentTime(new Date()));
  // How the status window shows their stats locked.
  conn.send(out.statLocks(mobile));
  // Their skills as they are, with whatever coming in did to them: the client says how much a skill
  // rose or fell from what it last had, and without this it starts every skill at nothing. What was
  // told of skills while held back above is already in it: sent after it, it would be out of date.
  conn.send(skillList(mobile));
  conn.send(out.systemMessage(`Welcome to ${ctx.config.serverName}, ${mobile.name}.`));
  announceArrival(ctx.world, mobile);
  for (const packet of afterLogin) if (!skillsTold(packet)) conn.send(packet);

  ctx.log.info(`${conn} ${mobile.name} entered the world at ${mobile.x},${mobile.y},${mobile.z}`);
}

/**
 * 0x3A as the server sends it: one skill's change (type 0xDF) or every skill with its cap (type 2).
 * Either, held back while coming in, is older than the list sent after it.
 */
function skillsTold(packet: Buffer): boolean {
  return packet[0] === 0x3a && (packet[3] === 0xdf || packet[3] === 0x02);
}

function characterInSlot(conn: Connection, slot: number): CharacterRecord {
  const serial = conn.account?.characters[slot];
  const character =
    serial === null || serial === undefined ? undefined : conn.ctx.world.characters.get(serial);
  if (!character) throw new ProtocolError(`no character in slot ${slot}`);
  return character;
}

/**
 * Whether another of the account's characters is in the world still (lingering after its
 * connection closed): then no other may be played until it has gone, or is played itself. The
 * client is told so ("Another character from this account is currently online in this world.",
 * its popup 5) and stays at its list of characters.
 */
function accountInUse(conn: Connection, except?: number): boolean {
  const account = conn.account;
  if (!account) return false;
  const inUse = account.characters.some((serial) => {
    if (serial === null || serial === except) return false;
    const mobile = conn.ctx.world.mobiles.get(serial);
    return mobile !== undefined && !mobile.npc;
  });
  if (inUse) conn.send(popupMessage(Popup.charInWorld));
  return inUse;
}

/** 0x5D: play the character in a slot. */
function playCharacter(conn: Connection, reader: PacketReader): void {
  reader.skip(4 + 30 + 2 + 4 + 4 + 4 + 16);
  const character = characterInSlot(conn, reader.u32());
  if (accountInUse(conn, character.serial)) return;
  enterWorld(conn, character);
}

/**
 * The body a new character is made in, by what the client asked: an elf from
 * Mondain's Legacy on, a gargoyle from Stygian Abyss on, and in an era
 * without the race asked for, a human.
 */
function bodyFor(genderRace: number, era: EraKey): { body: number; female: boolean; race: Race } {
  const female = (genderRace & 1) === 1;
  if (genderRace >= 6 && atLeast(era, 'sa'))
    return { body: female ? 667 : 666, female, race: 'gargoyle' };
  if (genderRace >= 4 && genderRace < 6 && atLeast(era, 'ml'))
    return { body: female ? 606 : 605, female, race: 'elf' };
  return { body: female ? 401 : 400, female, race: 'human' };
}

/**
 * What a new character's three stats come to: 80 from a client that chooses three starting skills,
 * 90 from one that chooses four. Each is from 10 to 60.
 */
const startingStatTotal = (skillCount: 3 | 4): number => (skillCount === 4 ? 90 : 80);
/** What its starting skills come to, in points: 100 among three, 120 among four, none over 50. */
const startingSkillTotal = (skillCount: 3 | 4): number => (skillCount === 4 ? 120 : 100);

/**
 * How old a character must be before its player may delete it: seven days, as the game has it
 * ("That character is not old enough to delete. The character must be 7 days old before it can
 * be deleted."), where the "character-rules" system does not say otherwise.
 */
export const characterDeletion = { youngerThanMs: 7 * 24 * 60 * 60 * 1000 };

/** That, as the shard's scripts have it, in milliseconds. */
function tooYoungMs(world: World): number {
  const days = world.deleteAfterDays?.();
  return days === undefined ? characterDeletion.youngerThanMs : days * 24 * 60 * 60 * 1000;
}

/** Skills no new character starts with: Remove Trap and Spellweaving (and Stealth, but for a ninja). */
const NOT_AT_CREATION = new Set([48, 54]);

type Profession = { stats: readonly number[]; skills: readonly (readonly [number, number])[] };

/**
 * The professions whose stats and skills are the server's to say, as
 * ServUO's CharacterCreation has them (its VerifyProfession, SetStats and
 * SetSkills), each from the era that brought it: a necromancer (4) and a
 * paladin (5) from Age of Shadows; a samurai (6) and a ninja (7) from Samurai
 * Empire. What they start with besides is given by a script (game/items/starting-kits.ts).
 */
const PROFESSIONS: Readonly<Record<number, Profession & { since: EraKey }>> = {
  4: {
    since: 'aos',
    stats: [25, 20, 45],
    skills: [
      [Skill.necromancy, 30],
      [Skill.spiritSpeak, 30],
      [Skill.swordsmanship, 30],
      [Skill.meditation, 20],
    ],
  },
  5: {
    since: 'aos',
    stats: [45, 20, 25],
    skills: [
      [Skill.chivalry, 30],
      [Skill.swordsmanship, 30],
      [Skill.focus, 30],
      [Skill.tactics, 30],
    ],
  },
  6: {
    since: 'se',
    stats: [40, 30, 20],
    skills: [
      [Skill.bushido, 30],
      [Skill.swordsmanship, 30],
      [Skill.anatomy, 30],
      [Skill.healing, 30],
    ],
  },
  7: {
    since: 'se',
    stats: [40, 30, 20],
    skills: [
      [Skill.ninjitsu, 30],
      [Skill.hiding, 30],
      [Skill.fencing, 30],
      [Skill.stealth, 30],
    ],
  },
};

/**
 * The first three professions as a client of four starting skills (7.0.16.0 on) offers them: their
 * stats and skills are the server's to say too, as ServUO's SetStats and SetSkills have them. What
 * the client sends for them is not trusted: ClassicUO, for one, cannot match the "Evaluate
 * Intelligence" of the client's Prof.txt to a skill, and sends a mage only three of their four.
 * A client of three starting skills sends its own templates, which are checked as any choice is.
 */
const FOUR_SKILL_PROFESSIONS: Readonly<Record<number, Profession>> = {
  1: {
    stats: [45, 35, 10],
    skills: [
      [Skill.anatomy, 30],
      [Skill.healing, 30],
      [Skill.swordsmanship, 30],
      [Skill.tactics, 30],
    ],
  },
  2: {
    stats: [25, 20, 45],
    skills: [
      [Skill.evaluatingIntelligence, 30],
      [Skill.wrestling, 30],
      [Skill.magery, 30],
      [Skill.meditation, 30],
    ],
  },
  3: {
    stats: [60, 15, 15],
    skills: [
      [Skill.mining, 30],
      [Skill.armsLore, 30],
      [Skill.blacksmithy, 30],
      [Skill.tinkering, 30],
    ],
  },
};

/** 0x00 (three starting skills) and 0xF8 (four, from 7.0.16.0): create a character and play it. */
function createCharacter(skillCount: 3 | 4) {
  return async (conn: Connection, reader: PacketReader): Promise<void> => {
    const { ctx, account } = conn;
    if (!account) throw new ProtocolError('character creation without an account');

    reader.skip(4 + 4 + 1);
    const chosenName = reader.ascii(30).trim();
    reader.skip(2 + 4 + 8); // unknown, client flags, unknown
    const asked = reader.u8();
    reader.skip(15);
    const genderRace = reader.u8();
    let stats = [reader.u8(), reader.u8(), reader.u8()];
    // A client's creation gives each stat 10 to 60 and all its points among the three: one that asks otherwise starts with ten of each.
    if (
      stats.some((stat) => stat < 10 || stat > 60) ||
      stats.reduce((sum, stat) => sum + stat, 0) !== startingStatTotal(skillCount)
    )
      stats = [10, 10, 10];
    // Starting skills: up to 50 points each, no skill chosen twice, and all the points spent (100, or 120 among four).
    // A choice that is not so is no choice: the character starts with no skill at all.
    const skills: Record<string, number> = {};
    /** The skills in the order they were chosen: what a new character is given for them goes by it (game/items/starting-kits.ts). */
    let chosen: number[] = [];
    let skillTotal = 0;
    let validSkills = true;
    for (let i = 0; i < skillCount; i++) {
      const id = reader.u8();
      const points = reader.u8();
      if (points === 0) continue;
      if (id >= SKILL_COUNT || points > 50 || chosen.includes(id)) validSkills = false;
      skills[id] = points * 10;
      skillTotal += points;
      chosen.push(id);
    }
    if (!validSkills || skillTotal !== startingSkillTotal(skillCount)) {
      for (const id of Object.keys(skills)) delete skills[id];
      chosen = [];
    }
    // From Age of Shadows on there are two professions more, and from Samurai Empire two more again, whose stats and skills are the server's to say, as ServUO has them.
    const fixed = PROFESSIONS[asked];
    const given =
      fixed && atLeast(ctx.world.era, fixed.since)
        ? fixed
        : skillCount === 4
          ? FOUR_SKILL_PROFESSIONS[asked]
          : undefined;
    // One the world's era does not have is no profession (advanced), as ServUO's VerifyProfession has it.
    const profession = asked <= 3 || given ? asked : 0;
    if (given) {
      stats = [...given.stats];
      for (const id of Object.keys(skills)) delete skills[id];
      for (const [id, points] of given.skills) skills[id] = points * 10;
      chosen = given.skills.map(([id]) => id);
    }
    for (const id of [...chosen])
      if (NOT_AT_CREATION.has(id) || (id === Skill.stealth && profession !== 7)) {
        delete skills[id];
        chosen = chosen.filter((one) => one !== id);
      }
    const skinHue = reader.u16();
    const hairId = reader.u16();
    const hairHue = reader.u16();
    const beardId = reader.u16();
    const beardHue = reader.u16();
    reader.skip(1);
    const cityIndex = reader.u8();
    // The slot and the client's address, then the hues chosen for the shirt and trousers.
    reader.skip(4 + 4);
    const shirtHue = reader.u16();
    const pantsHue = reader.u16();

    // Nobody is made while another of the account's characters is still in the world.
    if (accountInUse(conn)) return;
    // The slots of the world's era: an account from an earlier one is given the later slots here.
    ctx.accounts.openSlots(account, ctx.world.era);
    const slot = account.characters.indexOf(null);
    if (slot === -1) throw new ProtocolError('character creation with no free slot');
    // An account the shard's scripts allow fewer characters (Endless Journey's free accounts: "Endless Journey accounts may
    // only create up to two characters per server", 1158412) is refused as one with no slot free is.
    const most = ctx.world.accountLimits?.characters?.(account.username);
    if (most !== undefined && account.characters.filter((one) => one !== null).length >= most)
      throw new ProtocolError(`character creation past the account's ${most} characters`);
    if (!NAME_PATTERN.test(chosenName))
      throw new ProtocolError(`invalid character name "${chosenName}"`);
    // A name the game refuses (a title at its start, an offensive word, a rank's or the game's own word) becomes "Generic Player", as the game has it.
    const name = acceptableName(chosenName) ? chosenName : REFUSED_NAME;

    // The cities as the world offers them now: the world's era's, each on a map that is open, in the order
    // such a client is sent them.
    const now = startCitiesNow(
      ctx.config.startCities,
      ctx.world,
      supports(conn.version, ProtocolChange.newCharacterList),
    );
    // The one chosen is by its place in the list the client was shown, kept as it was sent, and begun in
    // where the world has that city now (Trammel's, once it opens); where the cities were set anew since (an
    // era moved on), one of its name set at the same place, or else the one of its name, when it is one
    // city. One the world offers no more is not begun in: the first it offers now is.
    const shown = (conn.startCities ?? now)[cityIndex];
    const from = shown && configuredStartCity(shown);
    const named = shown
      ? now.filter((one) => one.city === shown.city && one.building === shown.building)
      : [];
    const placed = named.filter((one) => {
      const set = configuredStartCity(one);
      return set.map === from?.map && set.x === from.x && set.y === from.y && set.z === from.z;
    });
    const only = (some: typeof now) => (some.length === 1 ? some[0] : undefined);
    const kept = now.find((one) => configuredStartCity(one) === from) ?? placed[0] ?? only(named);
    const [str = 10, dex = 10, int = 10] = stats;
    const { body, female, race } = bodyFor(genderRace, ctx.world.era);
    // A gargoyle begins in the Royal City, the gargoyles' own, where it is offered (Ter Mur open), whichever it chose.
    const city =
      (race === 'gargoyle' ? now.find((one) => one.city === GARGOYLE_START_CITY) : undefined) ??
      kept ??
      now[0];
    if (!city) throw new Error('no start cities defined');

    // As the shard's own scripts would have them start, if any has a say.
    const asMade = {
      name,
      account: account.username,
      race,
      female,
      profession,
      stats: { str, dex, int },
      skills: new Map(chosen.map((id) => [id, skills[id] ?? 0])),
      at: { map: city.map, x: city.x, y: city.y, z: city.z },
    };
    const start: NewCharacter = ctx.world.newCharacter?.(asMade) ?? asMade;

    const character: CharacterRecord = {
      serial: ctx.world.allocateMobileSerial(),
      name,
      female,
      body,
      race,
      // 0x8000 marks a skin hue so the client renders it as partial hue. It is one of the race's own skins, whatever was asked.
      hue: skinOfRace(skinHue, race),
      ...start.at,
      direction: 4,
      ...start.stats,
      skills: Object.fromEntries(start.skills),
      createdAt: Date.now(),
    };
    ctx.world.addCharacter(character);
    // Their hair and beard, and a pack: what they start with besides, clothes and all, is the game's to give (game/items/starting-kits.ts).
    dressNewCharacter(ctx.world, character, {
      // A gargoyle's horns are of the horns' colours.
      hair: {
        itemId: hairFits(hairId, race, female) ? hairId : 0,
        hue: hairHueOfRace(hairHue, race),
      },
      beard: {
        itemId: beardFits(beardId, race, female) ? beardId : 0,
        hue: hairHueOfRace(beardHue, race),
      },
    });
    account.characters[slot] = character.serial;
    ctx.accounts.touch(account);
    await ctx.save();
    // Gone while the character was being saved: it is theirs to play when they come back, and nobody enters the world.
    const left = conn.isClosed;
    // Deleted by staff meanwhile: there is nobody to play, and the client is let go to look at its list again.
    if (ctx.world.characters.get(character.serial) !== character) {
      ctx.log.info(`${conn} created character ${name}, which was deleted as it was being saved`);
      conn.close();
      return;
    }
    ctx.log.info(`${conn} created character ${name} in slot ${slot}`);
    ctx.world.events.emit('character.created', {
      serial: character.serial,
      name,
      account: account.username,
      profession,
      race,
      skills: [...start.skills],
      ...(start.placed ? { placed: true } : {}),
      shirtHue: shirtHue & 0x3fff,
      pantsHue: pantsHue & 0x3fff,
    });
    if (!left) enterWorld(conn, character);
  };
}

/**
 * 0x83: delete the character in a slot, with everything it owns. One that may not be deleted is
 * refused with the reason (0x85) and the list as it stands: a slot with nobody in it, a character
 * that is in the world (lingering after its connection closed), or one made too lately (staff may
 * delete their characters at any age).
 */
async function deleteCharacter(conn: Connection, reader: PacketReader): Promise<void> {
  reader.skip(30);
  const slot = reader.u32();
  const { ctx, account } = conn;
  if (!account) throw new ProtocolError('character deletion without an account');
  const serial = account.characters[slot];
  const character =
    serial === null || serial === undefined ? undefined : ctx.world.characters.get(serial);
  const refusal = !character
    ? DeleteRefusal.noSuchCharacter
    : ctx.world.mobiles.has(character.serial)
      ? DeleteRefusal.beingPlayed
      : Date.now() - (character.createdAt ?? 0) < tooYoungMs(ctx.world) &&
          ctx.roles.levelOf(account.username) === 0
        ? DeleteRefusal.tooYoung
        : undefined;
  if (!character || refusal !== undefined) {
    ctx.log.info(
      `${conn} was refused the deleting of ${character ? character.name : `slot ${slot}`} (reason ${refusal})`,
    );
    conn.send(deleteRefused(refusal ?? DeleteRefusal.noSuchCharacter));
    conn.send(characterListUpdate(characterNames(conn, account)));
    return;
  }

  ctx.world.deleteCharacter(character.serial);
  account.characters[slot] = null;
  ctx.accounts.forgetCharacter(character.serial);
  ctx.accounts.touch(account);
  await ctx.save();
  ctx.log.info(`${conn} deleted character ${character.name}`);
  conn.send(characterListUpdate(characterNames(conn, account)));
}

export const characterHandlers: readonly (readonly [number, HandlerEntry])[] = [
  [0x5d, { states: ['charselect'], handle: playCharacter }],
  [0x00, { states: ['charselect'], handle: createCharacter(3) }],
  [0xf8, { states: ['charselect'], handle: createCharacter(4) }],
  [0x83, { states: ['charselect'], handle: deleteCharacter }],
];
