// Zero-shell container healthcheck for UOJS.
//
// Verifies that:
// 1. The login service's internal shard coordinator port accepts TCP connections.
// 2. When the admin panel is enabled, GET / responds with HTTP 200 (proving the event loop is
//    responsive, without touching login rate limits or writing noisy log entries).

import { readFileSync } from 'node:fs';
import { connect } from 'node:net';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const DEFAULT_CONFIG = '/data/login.config.json';

export function readPorts(configPath = DEFAULT_CONFIG): {
  servicePort: number;
  panelPort: number | null;
} {
  let servicePort = 2600;
  let panelPort: number | null = 2594;
  try {
    const cfg = JSON.parse(readFileSync(configPath, 'utf8')) as Record<string, unknown>;
    if (typeof cfg['servicePort'] === 'number' && cfg['servicePort'] > 0) {
      servicePort = cfg['servicePort'];
    }
    if (cfg['panelPort'] === null) {
      panelPort = null;
    } else if (typeof cfg['panelPort'] === 'number' && cfg['panelPort'] > 0) {
      panelPort = cfg['panelPort'];
    }
  } catch {
    // Use defaults if config is not readable yet.
  }
  return { servicePort, panelPort };
}

export function checkTcp(host: string, port: number, timeoutMs = 3000): Promise<void> {
  return new Promise((done, fail) => {
    const socket = connect({ host, port });
    const timer = setTimeout(() => {
      socket.destroy();
      fail(new Error(`TCP ${host}:${port} timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    socket.once('connect', () => {
      clearTimeout(timer);
      socket.destroy();
      done();
    });
    socket.once('error', (error) => {
      clearTimeout(timer);
      fail(new Error(`TCP ${host}:${port} failed: ${error.message}`));
    });
  });
}

export async function checkHttp(url: string, timeoutMs = 3000): Promise<void> {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) {
    throw new Error(`HTTP ${url} returned ${response.status}`);
  }
}

export async function runHealthcheck(configPath = DEFAULT_CONFIG, timeoutMs = 3000): Promise<void> {
  const { servicePort, panelPort } = readPorts(configPath);
  await checkTcp('127.0.0.1', servicePort, timeoutMs);
  if (panelPort !== null) {
    await checkHttp(`http://127.0.0.1:${panelPort}/`, timeoutMs);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const configPath = process.env['UOJS_CONFIG'] || DEFAULT_CONFIG;
  runHealthcheck(configPath).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
