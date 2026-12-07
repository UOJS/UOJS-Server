import { readFileSync } from 'node:fs';
import { isIPv4 } from 'node:net';

/**
 * A login service run by a host for a customer (see "A hosted login service"
 * in https://uojs.dev/docs/running/login-service): what the host allows it, read from a file of
 * the host's own, given with `--hosted`, which the customer's panel never
 * writes. Without one a login service is its owner's, under no limits.
 */
export interface Hosted {
  /** The address players' clients are sent to for its shards: the host's public one. */
  publicAddress: string;
  /** The most shards it runs at once, and the most it may have made. */
  maxShards: number;
  /** The ports its shards may take: those the host lets players reach. */
  shardPorts: readonly number[];
  /** What the host shows to ask how the service stands and to start and stop its shards. */
  hostKey: string;
  /** The folder of UO client files the host provides, given to each shard as it is made and each time it starts; null for none. */
  clientDir: string | null;
  /**
   * A folder that holds every shard's own scripts, each in a folder of its
   * shard's name: one place the host can let the customer reach by SFTP, with
   * nothing in it but scripts. Null keeps each shard's scripts beside its data.
   */
  scriptsDir: string | null;
  /**
   * Where the owner brings their own client files: a folder holding a folder
   * of them for each shard that is to read its own, named after the shard's
   * folder. A shard without one, or with one that is not whole, reads
   * `clientDir`. Null where every shard reads `clientDir`.
   */
  shardClientsDir: string | null;
}

/** The shortest host key taken. */
const SHORTEST_KEY = 24;

export function validateHosted(value: unknown): Hosted {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw new Error('the hosted file must hold a JSON object');
  const given = value as Record<string, unknown>;
  const publicAddress = given['publicAddress'];
  if (typeof publicAddress !== 'string' || !isIPv4(publicAddress))
    throw new Error(`hosted publicAddress must be an IPv4 address, got "${String(publicAddress)}"`);
  const maxShards = given['maxShards'];
  if (typeof maxShards !== 'number' || !Number.isInteger(maxShards) || maxShards < 0)
    throw new Error('hosted maxShards must be a whole number, 0 or more');
  const ports = given['shardPorts'];
  if (
    !Array.isArray(ports) ||
    ports.some((port) => !Number.isInteger(port) || port < 1 || port > 65535)
  )
    throw new Error('hosted shardPorts must be a list of ports, each 1-65535');
  const hostKey = given['hostKey'];
  if (typeof hostKey !== 'string' || hostKey.length < SHORTEST_KEY)
    throw new Error(`hosted hostKey must be at least ${SHORTEST_KEY} characters`);
  const clientDir = given['clientDir'] ?? null;
  if (clientDir !== null && typeof clientDir !== 'string')
    throw new Error('hosted clientDir must be a folder, or left out');
  const scriptsDir = given['scriptsDir'] ?? null;
  if (scriptsDir !== null && typeof scriptsDir !== 'string')
    throw new Error('hosted scriptsDir must be a folder, or left out');
  const shardClientsDir = given['shardClientsDir'] ?? null;
  if (shardClientsDir !== null && typeof shardClientsDir !== 'string')
    throw new Error('hosted shardClientsDir must be a folder, or left out');
  return {
    publicAddress,
    maxShards,
    shardPorts: [...new Set(ports as number[])].sort((a, b) => a - b),
    hostKey,
    clientDir,
    scriptsDir,
    shardClientsDir,
  };
}

/** Reads the host's file. A file that is missing or wrong stops the service from starting: it must not run unlimited. */
export function loadHosted(path: string): Hosted {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error(
      `the hosted file ${path} could not be read: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  return validateHosted(parsed);
}

/** A shard as the host is told of it. */
export interface HostedShard {
  folder: string;
  name: string;
  /** The era it is of, by its name ("Endless Journey"); null while it has not joined. */
  era: string | null;
  port: number;
  state: string;
  enabled: boolean;
  /** Whether it has joined, so that players can pick it. */
  connected: boolean;
  players: number;
  startedAt: string | null;
  crashes: number;
}

/** How a hosted service stands, as `GET /host/status` answers. */
export interface HostedStatus {
  players: number;
  /** The panel has no admin yet; `adminCode` makes the first. */
  needsAdmin: boolean;
  adminCode: string | null;
  publicAddress: string;
  maxShards: number;
  shardPorts: readonly number[];
  shards: HostedShard[];
}
