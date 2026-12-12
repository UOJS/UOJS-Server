import { existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import type { ServerContext } from '../network/connection.ts';
import { clientDataDir } from '../config.ts';
import {
  checkClientFolder,
  likelyClientFolders,
  windowProblemNow,
} from '../world/client-folder.ts';
import { clientMetrics } from '../world/client-metrics.ts';
import { resolveContentDir, suggestedContentDir } from '../world/content.ts';
import { ERAS, atLeast, eraChangeProblem, eraOf, type EraKey } from '../world/eras.ts';
import { havenProblem } from '../world/haven.ts';
import { maginciaProblem } from '../world/magincia.ts';
import { HttpError, type Action, type Body, type Read } from './admin-api.ts';
import type { ConfigStore } from './settings.ts';

/**
 * The first setup of a shard, which the panel walks a new shard's admin
 * through once the first admin is made: the shard itself (its name, era,
 * client and content folders), who can connect, filling the world, and staff
 * and safety. Each page is done with the panel's own actions (settings, the
 * era, the world's spawns and decoration, roles); what is here is what they
 * do not say: what there is to choose from, a client folder looked at before
 * the shard is restarted with it, how far the setup has come, and a restart.
 * It can be opened again from Settings at any time.
 *
 * A shard a host runs for a customer (`hosted` in its config) has no page for
 * who can connect, which its host decides, and is not asked for its folders:
 * the client files and the content are what its host provides. Nor has a
 * shard its owner's login service runs (`reachFromService`): who can connect
 * is asked once, on the service's own setup, for every shard it runs.
 */

/** Where the world keeps how far its setup has come. */
const STORE = '~onboarding';

export const ONBOARDING_STEPS = ['shard', 'connect', 'world', 'staff'] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

/** The pages a shard's setup has: without who can connect, where its host or its login service decides that. */
export function onboardingSteps(reachedElsewhere: boolean): readonly OnboardingStep[] {
  return reachedElsewhere
    ? ONBOARDING_STEPS.filter((step) => step !== 'connect')
    : ONBOARDING_STEPS;
}

export interface OnboardingState {
  /** Finished, or put aside: the panel no longer opens it by itself. */
  done: boolean;
  /** Each page done, and when. */
  steps: Partial<Record<OnboardingStep, string>>;
  /** What of the world was raised from the setup. */
  raised: string[];
}

/** What the setup can raise in the world: the panel's own action for each, and the system that does it. */
const PIECES: readonly {
  key: string;
  label: string;
  about: string;
  service: string;
  path: string;
  body?: Record<string, unknown>;
  /** The era it comes with, where it is not every era's; and the one that took it away, where one did. */
  since?: EraKey;
  until?: EraKey;
  /** Why the era of `until` has none of it, said on its greyed-out row. */
  gone?: string;
  /** Placed from the content folder (its decoration and spawn files): nothing without it. */
  content?: true;
  /** Placed on this one map only: nothing where the world does not have it open. */
  map?: { id: number; name: string };
}[] = [
  {
    key: 'decoration',
    content: true,
    label: 'Decoration',
    about: 'Doors, signs, moongates, teleporters, lights and the rest of what stands in the world.',
    service: 'decoration',
    path: '/api/world/decoration',
  },
  {
    key: 'spawns',
    content: true,
    label: 'Creatures and townsfolk',
    about:
      "The world's spawn points: creatures in the wild and dungeons, vendors, healers and guards in the towns.",
    service: 'world-spawns',
    path: '/api/world/spawns',
  },
  {
    key: 'khaldun',
    label: "Khaldun's moving parts",
    about:
      "In Felucca's Khaldun: the hidden passage's walls and floors that change as someone comes near, its lights and sounds, and the switch, lever, stone and great door of its way in.",
    service: 'khaldun',
    map: { id: 0, name: 'Felucca' },
    path: '/api/world/khaldun',
  },
  {
    key: 'champions',
    label: 'Champion spawns',
    about: 'The champion spawns of the dungeons and the Lost Lands, each raising its champion.',
    service: 'champion-spawns',
    path: '/api/world/champions',
  },
  {
    key: 'factions',
    label: 'Factions',
    about: "The faction stones, monoliths and towns' sigils.",
    service: 'factions',
    path: '/api/world/factions',
    until: 'hs',
    gone: 'Vice vs Virtue took the place of Factions.',
  },
  {
    key: 'vvv',
    label: 'The Silver Traders',
    about:
      "High Seas' Vice vs Virtue: the Silver Trader by the bank of each of its eight battle cities on Felucca, who trades members' silver for rewards.",
    service: 'vvv',
    path: '/api/world/vvv',
    body: { action: 'place' },
    since: 'hs',
  },
  {
    key: 'doom',
    label: 'Doom',
    about: 'The Dungeon Doom of Malas: its gauntlet, its fixtures and its artifacts.',
    service: 'doom',
    path: '/api/world/doom',
    since: 'aos',
  },
  {
    key: 'peerless',
    label: 'The peerless',
    about:
      "The altars of Mondain's Legacy's six dungeon masters, where an offering of keys calls each up, with the ways out of their rooms.",
    service: 'peerless',
    path: '/api/world/peerless',
    since: 'ml',
  },
  {
    key: 'sa-peerless',
    label: 'The instanced lairs',
    about:
      "Stygian Abyss's lairs of Medusa and the Stygian Dragon on Ter Mur: their platforms and braziers for the keys, the gates out of each copy, and the serpents' nests.",
    service: 'sa-peerless',
    path: '/api/world/sa-peerless',
    since: 'sa',
  },
  {
    key: 'shadowguard',
    label: 'Shadowguard',
    about:
      "Time of Legends' fortress of Minax above the Valley of Eodon, on Ter Mur: the lobby's crystal ball where its encounters are chosen, its red doors and ankh, and the rooftops' centrepieces.",
    service: 'shadowguard',
    path: '/api/world/shadowguard',
    since: 'tol',
  },
  {
    key: 'haven',
    content: true,
    label: "Uzeraan's Turmoil",
    about: "The new players' quest in Haven, in Uzeraan's mansion.",
    service: 'haven',
    path: '/api/world/quests',
    body: { quest: 'haven' },
    since: 'aos',
    until: 'ml',
    gone: "New Haven took the place of the Haven of before, and Uzeraan's Turmoil went with it.",
  },
  {
    key: 'dark-tides',
    content: true,
    label: 'Dark Tides',
    about: "The necromancers' quest of Malas.",
    service: 'dark-tides',
    path: '/api/world/quests',
    body: { quest: 'dark-tides' },
    since: 'aos',
  },
  {
    key: 'haochi',
    content: true,
    label: "Haochi's Trials",
    about: "The new samurai's quest, at the samurai's dojo on Malas.",
    service: 'haochi',
    path: '/api/world/quests',
    body: { quest: 'haochi' },
    since: 'se',
  },
  {
    key: 'emino',
    content: true,
    label: "Emino's Undertaking",
    about: "The new ninja's quest, at the ninja's dojo on Malas.",
    service: 'emino',
    path: '/api/world/quests',
    body: { quest: 'emino' },
    since: 'se',
  },
  {
    key: 'tokuno-treasures',
    content: true,
    label: 'Treasures of Tokuno',
    about: 'Ihara Soko in Zento, who takes the minor treasures for the greater.',
    service: 'treasures-of-tokuno',
    path: '/api/world/tokuno-treasures',
    since: 'se',
  },
  {
    key: 'ml-dungeons',
    content: true,
    label: "Mondain's Legacy's dungeons",
    about:
      "The ways into its dungeons (the Prism's, the Palace's, Blighted Grove's, Bedlam's, the Citadel's, the Labyrinth's, the Twisted Weald's) and the Citadel's secret walls.",
    service: 'ml-dungeons',
    path: '/api/world/ml-dungeons',
    since: 'ml',
  },
  {
    key: 'shrine-of-singularity',
    label: 'The Shrine of Singularity',
    about:
      "The shrine in Ter Mur's Holy City where the Sacred Quest, the way into the Abyss, is begun.",
    service: 'sacred-quest',
    path: '/api/world/ter-mur',
    body: { part: 'shrine' },
    since: 'sa',
  },
  {
    key: 'tomb-of-kings',
    label: 'The Tomb of Kings',
    about:
      "The tomb under the Holy City: its levers and chambers, the Serpent's Breath, the hidden bridge to the Abyss and the Arisen.",
    service: 'tomb-of-kings',
    path: '/api/world/ter-mur',
    body: { part: 'tomb' },
    since: 'sa',
  },
  {
    key: 'mini-champs',
    label: "The Abyss's mini-champions",
    about:
      'The thirteen places of the Stygian Abyss peopled in waves, each ending in a Renowned creature.',
    service: 'mini-champs',
    path: '/api/world/ter-mur',
    body: { part: 'mini-champs' },
    since: 'sa',
  },
  {
    key: 'underworld',
    label: "The Underworld's secrets",
    about:
      "The Underworld's secret rooms and the Tripartite Key's fragments, the Maze of Death, Navrey Night-Eyes' lair, the Puzzle Room and the Experimental Room.",
    service: 'underworld',
    path: '/api/world/ter-mur',
    body: { part: 'underworld' },
    since: 'sa',
  },
  {
    key: 'sutek',
    label: "Sutek's workshop",
    about:
      "Sutek the Mage's workshop in the Stygian Abyss, where his quest's clockwork recipe is worked: Sutek and the things on his tables.",
    service: 'mad-scientist',
    path: '/api/world/ter-mur',
    body: { part: 'workshop' },
    since: 'sa',
  },
  {
    key: 'sea-market',
    label: 'The Sea Market',
    about:
      "High Seas' Sea Market's people on Felucca and Trammel: the dockmaster, who dry docks ships and unloads their holds, the shipwright who sells the galleons, and the boat painter.",
    service: 'sea-market',
    path: '/api/world/sea-market',
    since: 'hs',
  },
  {
    key: 'fishmongers',
    label: 'The fishmongers',
    about:
      "High Seas' fishmongers at the docks of the eight ports on Felucca and Trammel, who give and take in the fishing guild's orders.",
    service: 'professional-fishing',
    path: '/api/world/fishmongers',
    since: 'hs',
  },
  {
    key: 'corgul-altars',
    label: "Corgul's altar",
    about:
      "High Seas' altar in Coventus on Felucca and Trammel, where a treasure map, a map of the world and blood raise Corgul the Soulbinder on his island.",
    service: 'sea-bosses',
    path: '/api/world/sea-bosses',
    body: { action: 'place-altars' },
    since: 'hs',
  },
  {
    key: 'shame',
    label: "Shame's altars and walls",
    about:
      "High Seas' revamped Shame on Felucca and Trammel: the three Guardian's Altars, where crystals of Shame call the level's guardian, and the three walls kept by cave trolls.",
    service: 'shame',
    path: '/api/world/shame',
    body: { action: 'place' },
    since: 'hs',
  },
  {
    key: 'wrong',
    label: "Wrong's prison and treasure room",
    about:
      "High Seas' revamped Wrong on Felucca and Trammel: the Prison of Nightmares' vanishing maze, barred doors and cell, the treasure room's enchanted chests, the prisoners' bedrolls and the stealable artifacts.",
    service: 'wrong',
    path: '/api/world/wrong',
    body: { action: 'place' },
    since: 'hs',
  },
  {
    key: 'void-pool',
    label: 'The Void Pool',
    about:
      "High Seas' revamped Covetous on Felucca and Trammel: the Void Pool its battles are fought for, Vela in Cove who gives its rewards, and Cora's lair.",
    service: 'void-pool',
    path: '/api/world/void-pool',
    body: { action: 'place' },
    since: 'hs',
  },
  {
    key: 'despise',
    label: "Despise's ankhs and the mysterious wisp",
    about:
      "High Seas' revamped Despise on Trammel: the good and evil stone ankhs that give wisp orbs, the gates between its levels, and the mysterious wisp by its entrance who sells for putrid hearts.",
    service: 'despise',
    path: '/api/world/despise',
    body: { action: 'place' },
    since: 'hs',
  },
  {
    key: 'exodus-encounter',
    label: 'Clockwork Exodus and the Nexus',
    about:
      "High Seas' Exodus Encounter on Ilshenar: Clockwork Exodus in what was Ver Lor Reg, whom the ritual at a shrine reaches, and the Exodus Dungeon's Nexus machines and keypunch reader.",
    service: 'exodus-encounter',
    path: '/api/world/exodus-encounter',
    body: { action: 'place' },
    since: 'hs',
  },
  {
    key: 'exploring-the-deep',
    label: 'Exploring the Deep',
    about:
      "High Seas' Exploring the Deep: Hepler Paulson in Trinsic and the chain's people, Cousteau Perron's house, the Sorcerer's plates, Gravewater Lake's whirlpool and the wreck of the BMV Ararat.",
    service: 'exploring-the-deep',
    path: '/api/world/exploring-the-deep',
    body: { action: 'place' },
    since: 'hs',
  },
  {
    key: 'blackthorn-dungeon',
    label: "Castle Blackthorn's dungeon's doors",
    about:
      "High Seas' Castle Blackthorn's dungeon on Felucca and Trammel: its doors and blockers (its spawns, Agents of the Crown and invasions come by themselves).",
    service: 'blackthorn-dungeon',
    path: '/api/world/blackthorn-dungeon',
    body: { action: 'place-fixtures' },
    since: 'hs',
  },
  {
    key: 'arenas',
    label: 'The arenas',
    about:
      "High Seas' duelling arenas (Publish 73) in the Lost Lands on Trammel and Felucca, Haven and Ocllo: each an arena stone, two exit banners and an Arena Manager.",
    service: 'arenas',
    path: '/api/world/arenas',
    body: { action: 'raise' },
    since: 'hs',
  },
  {
    key: 'fire-casino',
    label: "Fortune's Fire Casino",
    about:
      "High Seas' casino on Trammel's Fire Island (Publish 78): its tents, cashiers, the dealers of Chuckles' Luck, Hi-Middle-Lo and Dice Rider, and the drinks girls.",
    service: 'fire-casino',
    path: '/api/world/fire-casino',
    body: { action: 'place' },
    since: 'hs',
  },
  {
    key: 'huntmaster',
    label: "The Huntmaster's guild",
    about:
      "High Seas' Huntmaster's Challenge (Publish 88): the Huntmaster in Skara Brae's Ranger's Guild on Felucca and Trammel, and the guild's trophy displays.",
    service: 'huntmaster',
    path: '/api/world/huntmaster',
    body: { action: 'place' },
    since: 'hs',
  },
  {
    key: 'honesty-boxes',
    label: 'The lost and found boxes',
    about:
      "High Seas' Honesty (Publish 72): a lost and found box in the banks of the eight virtue towns on Felucca and Trammel, for the lost items about the land.",
    service: 'honesty',
    path: '/api/world/honesty',
    body: { action: 'place-boxes' },
    since: 'hs',
  },
  {
    key: 'the-ritual',
    label: "The Ritual's Crystal Lotus",
    about:
      "The Ritual's puzzle on Ter Mur, from High Seas: the Crystal Lotus's tiles and pedestal, and Bexil's playground (its givers come with the world spawns).",
    service: 'the-ritual',
    path: '/api/world/the-ritual',
    body: { action: 'place' },
    since: 'hs',
  },
];

export function onboardingState(ctx: ServerContext): OnboardingState | undefined {
  const kept = ctx.world.scriptData.get(STORE)?.get('state');
  return kept && typeof kept === 'object' ? (kept as OnboardingState) : undefined;
}

function keep(ctx: ServerContext, state: OnboardingState): void {
  ctx.world.setScriptData(STORE, 'state', state);
}

/**
 * A world from before the setup was there, which players have played in, has
 * been set up already: the panel does not open the setup by itself for it.
 */
export function settleOnboarding(ctx: ServerContext): void {
  // A new world has its setup to do, kept from the start, whoever plays in it before it is done.
  if (onboardingState(ctx) === undefined)
    keep(ctx, { done: ctx.world.characters.size > 0, steps: {}, raised: [] });
}

/** This machine's addresses on its networks, for players on them to be sent to. */
function networkAddresses(): string[] {
  return Object.values(networkInterfaces())
    .flat()
    .filter((one) => one !== undefined && one.family === 'IPv4' && !one.internal)
    .map((one) => one!.address);
}

export function buildOnboardingApi(deps: {
  ctx: ServerContext;
  settings: ConfigStore;
  /** Restarts the server in its process, when it was started in a way that lets it. */
  restart: (() => void) | undefined;
}): { reads: Record<string, Read>; actions: Record<string, Action> } {
  const { ctx, settings } = deps;
  const { world, config } = ctx;
  const state = (): OnboardingState =>
    onboardingState(ctx) ?? { done: false, steps: {}, raised: [] };
  const folderOf = (text: string): string => (isAbsolute(text) ? text : resolve(text));
  const steps = (): readonly OnboardingStep[] =>
    onboardingSteps(settings.hosted || settings.reachFromService);

  const reads: Record<string, Read> = {
    '/api/onboarding': () => {
      const values = settings.values();
      const uoDataDir = values['uoDataDir'] as string | null;
      const contentDir = values['contentDir'] as string | null;
      const hasCharacters = world.characters.size > 0;
      return {
        state: state(),
        steps: steps(),
        // A shard a host runs for a customer: its host decides who can connect, and provides its folders.
        hosted: settings.hosted,
        sharesAccounts: ctx.loginService !== undefined,
        canRestart: deps.restart !== undefined,
        pendingRestart: settings.pendingRestart,
        shard: {
          serverName: values['serverName'],
          era: world.era,
          eraName: eraOf(world.era).name,
          eras: ERAS.map((era) => {
            const why =
              era.key === world.era
                ? undefined
                : eraChangeProblem(world.era, era.key, hasCharacters);
            return {
              key: era.key,
              name: era.name,
              year: era.year,
              state: era.state,
              canMove: why === undefined && era.key !== world.era,
              ...(why ? { why } : {}),
            };
          }),
          uoDataDir,
          clientLoaded: world.tileData !== undefined,
          // What windows are laid out by that the client files read lack; nothing to say where none were read at all.
          windowProblem:
            world.tileData === undefined
              ? null
              : (windowProblemNow(clientMetrics(), clientDataDir(config, world.era).dir) ?? null),
          haven: world.havenOnMap ?? null,
          havenProblem: havenProblem(world.havenOnMap, world.era, settings.hosted) ?? null,
          magincia: world.maginciaOnMap ?? null,
          maginciaProblem: maginciaProblem(world.maginciaOnMap, world.era, settings.hosted) ?? null,
          // A hosted shard's client files are its host's to provide: there is nothing to look for.
          candidates: settings.hosted
            ? []
            : likelyClientFolders(uoDataDir).map((folder) =>
                checkClientFolder(folder, config.maps, world.era),
              ),
          contentDir,
          content: {
            found:
              contentDir !== null &&
              existsSync(join(resolveContentDir(contentDir), 'creatures.json')),
            suggested: suggestedContentDir(process.cwd()),
            creatures: Object.keys(world.content.creatures).length,
          },
        },
        connect: settings.hosted
          ? null
          : {
              host: values['host'],
              publicAddress: values['publicAddress'],
              port: values['port'],
              addresses: networkAddresses(),
              autoCreateAccounts: values['autoCreateAccounts'],
              adminHost: values['adminHost'],
              apiHost: values['apiHost'],
            },
        world: {
          pieces: PIECES.map((piece) => {
            const gone = piece.until !== undefined && atLeast(world.era, piece.until);
            const inEra = (piece.since === undefined || atLeast(world.era, piece.since)) && !gone;
            const offered = inEra && world.services.get(piece.service) !== undefined;
            // The decoration and spawns of the content folder, which the shard read as it started.
            const noContent = piece.content === true && world.content.decoration === undefined;
            const noMap = piece.map !== undefined && !world.mapOpen(piece.map.id);
            // Uzeraan's mansion stands only in the Haven of before; the map tells which it has.
            const newHaven = piece.key === 'haven' && world.haven !== 'old haven' && !gone;
            return {
              key: piece.key,
              label: piece.label,
              about: piece.about,
              path: piece.path,
              body: piece.body ?? {},
              offered: offered && !newHaven && !noContent && !noMap,
              raised: state().raised.includes(piece.key),
              ...(newHaven
                ? { why: "This world's map has New Haven, where Uzeraan's mansion stood." }
                : gone
                  ? {
                      why: `It ended with ${eraOf(piece.until!).name}: ${piece.gone ?? `that era has no ${piece.label}.`}`,
                    }
                  : !inEra
                    ? { why: `It comes with ${eraOf(piece.since!).name}.` }
                    : noContent
                      ? {
                          why: settings.hosted
                            ? 'It is placed from the content your host provides, which this shard has none of: ask your host for it.'
                            : 'It is placed from the content folder, which this shard has none of: set it on the first page.',
                        }
                      : !offered
                        ? { why: 'Its script is switched off.' }
                        : noMap
                          ? {
                              why: `It is on ${piece.map!.name}, which this world does not have open.`,
                            }
                          : {}),
            };
          }),
        },
        staff: {
          // Each with its access level's name (`level`) beside its key (`role`).
          roles: ctx.roles
            .all()
            .map((one) => ({ ...one, level: ctx.roles.level(one.role)?.name ?? one.role })),
          backupIntervalMinutes: values['backupIntervalMinutes'],
          backupsToKeep: values['backupsToKeep'],
          apiPort: values['apiPort'],
        },
      };
    },
  };

  const actions: Record<string, Action> = {
    '/api/onboarding/client': {
      run: (body: Body) => {
        if (settings.hosted)
          throw new HttpError(
            400,
            "A hosted shard reads its service's client files: there is no folder to give.",
          );
        const folder = typeof body['folder'] === 'string' ? body['folder'].trim() : '';
        if (!folder) throw new HttpError(400, 'Give the folder.');
        const era =
          typeof body['era'] === 'string' && ERAS.some((e) => e.key === body['era'])
            ? (body['era'] as EraKey)
            : world.era;
        const check = checkClientFolder(folderOf(folder), config.maps, era);
        // The eras whose maps and multis these files are, so the panel can offer one that fits them.
        const fits = check.problems.every((problem) => problem === check.windowProblem)
          ? []
          : ERAS.filter(
              (other) =>
                other.state !== 'planned' &&
                // Missing pictures and fonts are no matter of the era.
                checkClientFolder(folderOf(folder), config.maps, other.key).problems.every(
                  (problem) => problem === check.windowProblem,
                ),
            ).map((other) => other.key);
        return {
          message:
            check.problems.length === 0
              ? `${folder} has what ${eraOf(era).name} needs.`
              : check.problems.join(' '),
          data: { check, fits },
        };
      },
    },

    '/api/onboarding/step': {
      run: (body: Body) => {
        const now = state();
        const step = body['step'];
        if (typeof step === 'string') {
          if (!steps().includes(step as OnboardingStep))
            throw new HttpError(400, `"step" must be one of: ${steps().join(', ')}.`);
          now.steps[step as OnboardingStep] = new Date().toISOString();
        }
        const raised = body['raised'];
        if (typeof raised === 'string' && PIECES.some((piece) => piece.key === raised))
          now.raised = [...new Set([...now.raised, raised])];
        if (typeof body['done'] === 'boolean') now.done = body['done'];
        keep(ctx, now);
        return now.done
          ? 'The setup is done. It can be opened again from Settings.'
          : 'Saved how far the setup has come.';
      },
    },

    '/api/server/restart': {
      sensitive: true,
      run: () => {
        if (!deps.restart)
          throw new HttpError(
            501,
            'This server was not started in a way that lets the panel restart it.',
          );
        // After the reply has gone out.
        setTimeout(deps.restart, 300);
        return 'The server is saving and restarting. The panel will ask you to sign in again in a moment.';
      },
    },
  };

  return { reads, actions };
}
