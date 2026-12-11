import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer as createHttpServer } from 'node:http';
import { createServer as createTcpServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import {
  buildInitialLoginConfig,
  prepareLoginConfig,
  resolveConfigPath,
} from '../src/docker/entrypoint.ts';
import { readPorts, runHealthcheck } from '../src/docker/healthcheck.ts';
import { loadLoginConfig } from '../src/login/config.ts';

const ROOT = resolve(import.meta.dirname, '..', '..');

function withTempDir<T>(fn: (dir: string) => T): T {
  const dir = mkdtempSync(join(tmpdir(), 'uojs-docker-test-'));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('docker entrypoint', () => {
  it('resolves --config from argv or falls back to default', () => {
    assert.equal(
      resolveConfigPath(['--config', '/data/custom.json']),
      resolve('/data/custom.json'),
    );
    assert.throws(() => resolveConfigPath(['--config']), /--config requires/);
  });

  it('creates container-safe login.config.json accepted by loadLoginConfig', () => {
    withTempDir((dir) => {
      const configPath = join(dir, 'login.config.json');
      const warnings: string[] = [];
      const result = prepareLoginConfig(configPath, {}, (msg) => warnings.push(msg));

      assert.equal(result.created, true);
      assert.deepEqual(warnings, []);
      assert.equal(existsSync(join(dir, 'login-data')), true);
      assert.equal(existsSync(join(dir, 'shards')), true);
      assert.equal(result.config?.['host'], '0.0.0.0');
      assert.equal(result.config?.['panelHost'], '0.0.0.0');
      assert.equal(result.config?.['panelPort'], 2594);
      assert.equal(result.config?.['serviceHost'], '127.0.0.1');
      assert.equal(result.config?.['servicePort'], 2600);
      assert.equal(result.config?.['publicAddress'], '127.0.0.1');
      assert.equal(result.config?.['apiPort'], null);

      const loaded = loadLoginConfig(configPath);
      assert.equal(loaded.madeSecret, true);
      assert.equal(loaded.config.host, '0.0.0.0');
      assert.equal(loaded.config.panelHost, '0.0.0.0');
      assert.equal(loaded.config.panelPort, 2594);
      assert.equal(loaded.config.dataDir, join(dir, 'login-data'));
      assert.equal(loaded.config.shardsDir, join(dir, 'shards'));
    });
  });

  it('applies valid environment overrides and rejects invalid values', () => {
    const cfg = buildInitialLoginConfig(
      {
        UOJS_PUBLIC_ADDRESS: '203.0.113.10',
        UOJS_LOGIN_PORT: '2693',
        UOJS_PANEL_PORT: 'off',
        UOJS_PANEL_SECURE_COOKIES: 'true',
        UOJS_API_PORT: '2595',
        UOJS_WEB_PROXY: '127.0.0.1,172.16.0.0/12',
        UOJS_LOG_LEVEL: 'debug',
      },
      '/data',
    );
    assert.equal(cfg.publicAddress, '203.0.113.10');
    assert.equal(cfg.port, 2693);
    assert.equal(cfg.panelPort, null);
    assert.equal(cfg.panelSecureCookies, true);
    assert.equal(cfg.apiPort, 2595);
    assert.equal(cfg.webProxy, '127.0.0.1,172.16.0.0/12');
    assert.equal(cfg.logLevel, 'debug');

    assert.throws(
      () => buildInitialLoginConfig({ UOJS_PUBLIC_ADDRESS: 'not-an-ip' }),
      /IPv4 address/,
    );
    assert.throws(() => buildInitialLoginConfig({ UOJS_LOGIN_PORT: '99999' }), /1 and 65535/);
    assert.throws(() => buildInitialLoginConfig({ UOJS_LOG_LEVEL: 'verbose' }), /UOJS_LOG_LEVEL/);
  });

  it('preserves existing config and warns when loopback host breaks container port publishing', () => {
    withTempDir((dir) => {
      const configPath = join(dir, 'login.config.json');
      writeFileSync(
        configPath,
        JSON.stringify({ host: '127.0.0.1', panelHost: '127.0.0.1', panelPort: 2594 }),
      );
      const warnings: string[] = [];
      const result = prepareLoginConfig(configPath, {}, (msg) => warnings.push(msg));
      assert.equal(result.created, false);
      assert.equal(warnings.length, 2);
      assert.match(warnings[0]!, /host="127\.0\.0\.1"/);
      assert.match(warnings[1]!, /panelHost="127\.0\.0\.1"/);
    });
  });
});

describe('docker healthcheck', () => {
  it('succeeds when internal service port and admin panel respond', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'uojs-hc-test-'));
    const tcp = createTcpServer();
    const http = createHttpServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end('ok');
    });
    try {
      await new Promise<void>((done) => tcp.listen(0, '127.0.0.1', () => done()));
      await new Promise<void>((done) => http.listen(0, '127.0.0.1', () => done()));
      const servicePort = (tcp.address() as AddressInfo).port;
      const panelPort = (http.address() as AddressInfo).port;
      const configPath = join(dir, 'login.config.json');
      writeFileSync(configPath, JSON.stringify({ servicePort, panelPort }));

      assert.deepEqual(readPorts(configPath), { servicePort, panelPort });
      await runHealthcheck(configPath, 2000);

      await new Promise<void>((done) => http.close(() => done()));
      await assert.rejects(() => runHealthcheck(configPath, 1000));
    } finally {
      tcp.close();
      http.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('docker template hardening and tuning checks', () => {
  it('enforces hardened Debian Bookworm Slim multi-stage Dockerfile', () => {
    const dockerfile = readFileSync(join(ROOT, 'Dockerfile'), 'utf8');
    assert.match(dockerfile, /FROM node:\$\{NODE_VERSION\}-bookworm-slim AS builder/);
    assert.match(dockerfile, /FROM debian:bookworm-slim AS runtime/);
    assert.match(dockerfile, /npm ci --omit=dev --ignore-scripts/);
    assert.match(dockerfile, /find \/ -xdev -perm \/6000 -type f -exec chmod a-s/);
    assert.match(dockerfile, /rm -f \/bin\/sh \/bin\/bash \/bin\/dash/);
    assert.match(dockerfile, /USER 1000:1000/);
    assert.match(dockerfile, /libjemalloc2/);
    assert.match(dockerfile, /LD_PRELOAD=\/usr\/local\/lib\/libjemalloc\.so\.2/);
    assert.match(dockerfile, /NODE_OPTIONS="--max-old-space-size=/);
    assert.match(
      dockerfile,
      /HEALTHCHECK[\s\S]*CMD \["node", "\/app\/server\/src\/docker\/healthcheck\.ts"\]/,
    );
    assert.match(dockerfile, /ENTRYPOINT \["node", "\/app\/server\/src\/docker\/entrypoint\.ts"\]/);
  });

  it('enforces hardened runtime defaults in compose.yaml', () => {
    const compose = readFileSync(join(ROOT, 'compose.yaml'), 'utf8');
    assert.match(compose, /ghcr\.io\/uojs\/uojs-server:latest/);
    assert.match(compose, /read_only: true/);
    assert.match(compose, /no-new-privileges:true/);
    assert.match(compose, /cap_drop:\s*\n\s*- ALL/);
    assert.match(compose, /init: true/);
    assert.match(compose, /stop_grace_period: 45s/);
    assert.match(compose, /\/tmp:rw,noexec,nosuid,nodev/);
    assert.match(compose, /\/client:ro/);
    assert.match(compose, /net\.core\.somaxconn: 4096/);
  });
});
