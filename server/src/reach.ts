import { existsSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIPv4 } from 'node:net';
import { networkInterfaces } from 'node:os';
import { RUNNING } from './version.ts';

/**
 * Whether players outside can reach a port of this machine. uojs.dev is asked
 * to connect back to the address the question comes from, on the port named:
 * the port is all that is sent, and only when an admin asks. The question is
 * asked over IPv4, as Ultima Online clients connect.
 */

export const REACH_URL = 'https://uojs.dev/reach-check/';
/** uojs.dev gives up on the port after five seconds: this leaves time for the rest. */
const ASK_MS = 10_000;
/** The most of an answer read: uojs.dev's is a line of JSON. */
const MOST_READ = 64 * 1024;

/** What uojs.dev found on the port: it took the connection, turned it away, had no answer, or could not get there. */
export type ReachResult = 'open' | 'refused' | 'timeout' | 'unreachable';
const RESULTS: ReadonlySet<string> = new Set(['open', 'refused', 'timeout', 'unreachable']);

/** What uojs.dev said, as read. */
export interface ReachAnswer {
  /** What it found, or null where it did not try (`error` says why). */
  result: ReachResult | null;
  reachable: boolean;
  /** The address uojs.dev saw the question come from, which is the one it tried. */
  address: string | null;
  family: 'ipv4' | 'ipv6' | null;
  /** How long the connection took to be taken or turned away. */
  ms: number | null;
  /**
   * Why it did not try: uojs.dev's `post_only`, `bad_port`, `private_address`, `busy` or
   * `too_many`, or `unavailable` where uojs.dev could not be asked or its answer could not be read.
   */
  error: string | null;
  /** uojs.dev's sentence about what went wrong, or why it could not be asked. */
  problem: string | null;
  /** For `too_many` and `busy`: how many seconds to wait. */
  retryAfter: number | null;
}

/** Sends the question, and gives back uojs.dev's status and text. Tests give their own. */
export type ReachPoster = (url: string, body: string) => Promise<{ status: number; text: string }>;

/** Posts JSON over IPv4, with nothing but its content type and length besides. */
const postOverIpv4: ReachPoster = (url, body) =>
  new Promise((resolve, reject) => {
    const target = new URL(url);
    const send = target.protocol === 'https:' ? httpsRequest : httpRequest;
    const asked = send(
      target,
      {
        method: 'POST',
        family: 4,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
          'User-Agent': 'UOJS',
        },
      },
      (answer) => {
        const chunks: Buffer[] = [];
        let size = 0;
        answer.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > MOST_READ) asked.destroy(new Error('uojs.dev answered with too much'));
          else chunks.push(chunk);
        });
        answer.on('end', () =>
          resolve({ status: answer.statusCode ?? 0, text: Buffer.concat(chunks).toString('utf8') }),
        );
        answer.on('error', reject);
      },
    );
    const timer = setTimeout(
      () => asked.destroy(new Error('uojs.dev did not answer in time')),
      ASK_MS,
    );
    asked.on('close', () => clearTimeout(timer));
    asked.on('error', reject);
    asked.end(body);
  });

/** What could not be asked, as an answer. */
const unavailable = (problem: string): ReachAnswer => ({
  result: null,
  reachable: false,
  address: null,
  family: null,
  ms: null,
  error: 'unavailable',
  problem,
  retryAfter: null,
});

/** uojs.dev's answer as read: anything it might say that does not fit is unavailable. */
export function readReachAnswer(status: number, text: string): ReachAnswer {
  let said: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error();
    said = parsed as Record<string, unknown>;
  } catch {
    return unavailable(`uojs.dev answered ${status} with something that could not be read`);
  }
  const string = (key: string) => (typeof said[key] === 'string' ? (said[key] as string) : null);
  const number = (key: string) =>
    typeof said[key] === 'number' && Number.isFinite(said[key]) ? (said[key] as number) : null;
  const family = string('family');
  const known = {
    address: string('address'),
    family: family === 'ipv4' || family === 'ipv6' ? family : null,
    problem: string('problem'),
  } as const;
  if (said['ok'] === true) {
    const result = string('result');
    if (!result || !RESULTS.has(result))
      return unavailable('uojs.dev gave an answer that could not be read');
    return {
      ...known,
      result: result as ReachResult,
      reachable: result === 'open',
      ms: number('ms'),
      error: null,
      // A sentence comes only with a port that is not open.
      problem: result === 'open' ? null : known.problem,
      retryAfter: null,
    };
  }
  const error = string('error');
  if (said['ok'] !== false || !error)
    return unavailable(`uojs.dev answered ${status} with something that could not be read`);
  const wait = number('retry_after');
  return {
    ...known,
    result: null,
    reachable: false,
    ms: null,
    error,
    retryAfter: wait === null ? null : Math.max(1, Math.ceil(wait)),
  };
}

export class ReachChecker {
  private readonly url: string;
  private readonly post: ReachPoster;
  /** The question for each port under way: asked twice at once, it is asked once. */
  private readonly asking = new Map<number, Promise<ReachAnswer>>();
  /** The last check of each port, until the process ends. */
  private readonly checks = new Map<number, ReachCheck>();

  constructor(options: { url?: string; post?: ReachPoster } = {}) {
    this.url = options.url ?? REACH_URL;
    this.post = options.post ?? postOverIpv4;
  }

  /** Asks uojs.dev to try a port of this machine. Never throws: `error` and `problem` say what went wrong. */
  ask(port: number): Promise<ReachAnswer> {
    let asking = this.asking.get(port);
    if (!asking) {
      asking = this.read(port).finally(() => this.asking.delete(port));
      this.asking.set(port, asking);
    }
    return asking;
  }

  private async read(port: number): Promise<ReachAnswer> {
    try {
      const { status, text } = await this.post(this.url, JSON.stringify({ port }));
      return readReachAnswer(status, text);
    } catch (error) {
      const why = error instanceof Error ? error : new Error(String(error));
      const cause = (why.cause as Error | undefined)?.message ?? why.message;
      return unavailable(
        cause.startsWith('uojs.dev') ? cause : `uojs.dev could not be reached (${cause})`,
      );
    }
  }

  /** The last check of a port, or null. */
  last(port: number): ReachCheck | null {
    return this.checks.get(port) ?? null;
  }

  /** Keeps a check as the last of its port. */
  remember(check: ReachCheck): void {
    this.checks.set(check.port, check);
  }
}

/**
 * Whose port is checked, and so which settings the advice names:
 * - `shard`: a shard's own port and settings (its Settings page);
 * - `service`: the login service's login port and settings (the Login service page);
 * - `service-shard`: a shard the login service runs, whose addresses are the service's settings.
 */
export type ReachOf = 'shard' | 'service' | 'service-shard';

export interface ReachSetup {
  of: ReachOf;
  port: number;
  /** The address it listens on (host). */
  listensOn: string;
  /** The address players are sent to after they log in (publicAddress), or null where none is told. */
  sentTo: string | null;
}

/** What the machine is, for the advice: tests give their own. */
export interface ReachMachine {
  platform: NodeJS.Platform;
  /** UOJS runs in a Docker container, whose firewall and addresses are not the machine's. */
  docker: boolean;
  /** The machine's own IPv4 addresses on its networks. */
  localAddresses: string[];
}

/** The names systems give the networks of virtual machines, containers and VPNs. */
const VIRTUAL_NETWORK =
  /vEthernet|WSL|Hyper-V|VirtualBox|VMware|docker|^br-|^veth|virbr|^tun|^tap|^utun|tailscale|zerotier|wireguard|^wg/i;

export function thisMachine(): ReachMachine {
  return {
    platform: process.platform,
    docker: RUNNING.source === 'image' || existsSync('/.dockerenv'),
    localAddresses: Object.entries(networkInterfaces())
      // The networks of virtual machines, containers and VPNs on this machine: no router forwards to them.
      .filter(([name]) => !VIRTUAL_NETWORK.test(name))
      .flatMap(([, ones]) => ones ?? [])
      .filter((one) => one.family === 'IPv4' && !one.internal)
      .map((one) => one.address)
      // Given itself when nothing hands out addresses: a router cannot forward to it.
      .filter((address) => !address.startsWith('169.254.')),
  };
}

/** A check of a port, with what to do about it. */
export interface ReachCheck extends ReachAnswer {
  port: number;
  /** When it was checked. */
  checkedAt: string;
  /** What was found, in a sentence or two; `warnings` and `steps` go on from it. */
  found: string;
  /** The address players are sent to after logging in, where one is told. */
  sentTo: string | null;
  /** This machine's addresses on its networks, to forward the port to; empty in Docker. */
  localAddresses: string[];
  /** The command that lets the port through this machine's firewall, where one is known. */
  firewallRule: string | null;
  /** What is likely wrong and what to do, step by step; empty where nothing is. */
  steps: string[];
  /** What else stops players, though the port is reachable: where they are sent after logging in. */
  warnings: string[];
}

/** Whether an IPv4 address is one only this computer or a private network can reach. */
export function privateAddress(address: string): boolean {
  if (!isIPv4(address)) return false;
  const [a = 0, b = 0] = address.split('.').map(Number);
  return (
    a === 10 ||
    a === 127 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254) ||
    (a === 100 && b >= 64 && b <= 127) ||
    a === 0
  );
}

/** The settings the advice names, and where they are changed. */
function settingsOf(of: ReachOf) {
  return of === 'shard'
    ? {
        listen: 'Game address to listen on',
        sentTo: 'Address given to clients',
        where: "on this shard's Settings page",
      }
    : {
        listen: 'Where players log in',
        sentTo: 'Address players are sent to',
        where: 'on the Login service page',
      };
}

/** The line that lets a port through the firewall, by the system UOJS runs on. */
function firewallRuleFor(machine: ReachMachine, port: number): string | null {
  if (machine.docker) return null;
  if (machine.platform === 'win32')
    return `New-NetFirewallRule -DisplayName "UOJS port ${port}" -Direction Inbound -Protocol TCP -LocalPort ${port} -Action Allow`;
  if (machine.platform === 'linux') return `sudo ufw allow ${port}/tcp`;
  return null;
}

const minutes = (seconds: number): string =>
  seconds < 90 ? `${seconds} seconds` : `${Math.ceil(seconds / 60)} minutes`;

/** Asks uojs.dev to try a port, and says what was found and what to do about it. The check is kept as the port's last. */
export async function reachCheck(
  checker: ReachChecker,
  setup: ReachSetup,
  machine: ReachMachine = thisMachine(),
): Promise<ReachCheck> {
  const answer = await checker.ask(setup.port);
  const { port } = setup;
  const names = settingsOf(setup.of);
  const firewallRule = firewallRuleFor(machine, port);
  const localAddresses = machine.docker ? [] : machine.localAddresses;
  const at = answer.address ?? 'this machine';

  const steps: string[] = [];
  const warnings: string[] = [];
  const loopback = setup.listensOn.startsWith('127.');
  const listenStep = `It listens on ${setup.listensOn}, so only this computer can connect: set ${names.listen} to 0.0.0.0 ${names.where}, and restart.`;
  const forwardStep = machine.docker
    ? `UOJS runs in Docker: publish port ${port} from the container (-p ${port}:${port}, or under ports in compose.yaml), and forward TCP port ${port} on your router to the machine Docker runs on.`
    : localAddresses.length === 0
      ? `Forward TCP port ${port} on your router to this machine.`
      : `Forward TCP port ${port} on your router to this machine, at ${localAddresses.length === 1 ? localAddresses[0] : `one of ${localAddresses.join(', ')} (the one on the router's network)`}.`;
  const firewallStep = machine.docker
    ? `Allow TCP port ${port} in the firewall of the machine Docker runs on.`
    : machine.platform === 'win32'
      ? `Allow TCP port ${port} in Windows Firewall: run the line below in PowerShell as administrator.`
      : machine.platform === 'linux'
        ? `Allow TCP port ${port} in this machine's firewall: where it is ufw, with the line below.`
        : machine.platform === 'darwin'
          ? `Allow incoming connections for Node in System Settings, Network, Firewall.`
          : `Allow TCP port ${port} in this machine's firewall.`;
  const sharedAddressStep =
    'If it still fails, your internet provider may share one public address among many homes, which no forward can get past: ask them for a public address of your own.';

  let message: string;
  if (answer.result === 'open') message = `Players can reach port ${port} at ${at}.`;
  else if (answer.result === 'refused') {
    message = `uojs.dev reached ${at}, but port ${port} turned the connection away: nothing there takes players.`;
    if (loopback) steps.push(listenStep);
    steps.push(
      `${forwardStep} A router that is not told where the port goes turns it away. Check it forwards to this machine, not another.`,
      firewallStep,
    );
  } else if (answer.result === 'timeout' || answer.result === 'unreachable') {
    message =
      answer.result === 'timeout'
        ? `uojs.dev tried port ${port} at ${at} and had no answer in 5 seconds: a firewall or the router drops the connection.`
        : `uojs.dev could not get to ${at} at all, so port ${port} could not be tried.`;
    if (loopback) steps.push(listenStep);
    steps.push(firewallStep, forwardStep, sharedAddressStep);
  } else if (answer.error === 'private_address')
    message = `uojs.dev sees this machine at a private address${answer.address ? ` (${answer.address})` : ''}, so it can't test it from outside. This happens where the way out to the internet is itself a private network, as through some VPNs.`;
  else if (answer.error === 'too_many')
    message = `uojs.dev has been asked too often from this address: try again in ${answer.retryAfter !== null ? minutes(answer.retryAfter) : 'a few minutes'}.`;
  else if (answer.error === 'busy')
    message = `uojs.dev is busy: try again in ${answer.retryAfter !== null ? minutes(answer.retryAfter) : 'a moment'}.`;
  else if (answer.error === 'unavailable')
    message = `uojs.dev could not be asked: ${answer.problem ?? 'no answer'}. This machine may not reach the internet, or uojs.dev may be down: try again later.`;
  else
    message = `uojs.dev turned the check down: ${answer.problem ?? answer.error ?? 'no reason given'}.`;

  // Where players go after logging in: the client is sent there, at this port.
  const sentTo = setup.sentTo;
  if (sentTo && answer.address && answer.family === 'ipv4' && sentTo !== answer.address) {
    if (privateAddress(sentTo) && !privateAddress(answer.address))
      warnings.push(
        `After logging in, players are sent to ${sentTo}, which players outside ${sentTo.startsWith('127.') ? 'this computer' : 'your network'} cannot reach: set ${names.sentTo} to ${answer.address} ${names.where}.`,
      );
    else if (!privateAddress(sentTo))
      warnings.push(
        `After logging in, players are sent to ${sentTo}, but uojs.dev sees this machine at ${answer.address}. If its address has changed, set ${names.sentTo} to ${answer.address} ${names.where}.`,
      );
  }

  const check: ReachCheck = {
    ...answer,
    port,
    checkedAt: new Date().toISOString(),
    found: message,
    sentTo,
    localAddresses,
    firewallRule: steps.length > 0 ? firewallRule : null,
    steps,
    warnings,
  };
  checker.remember(check);
  return check;
}

/** A check in a few sentences, for the action's message: what was found, and any warnings. */
export function reachWords(check: ReachCheck): string {
  return [check.found, ...check.warnings].join(' ');
}
