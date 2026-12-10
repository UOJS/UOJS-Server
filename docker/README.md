# Running UOJS with Docker

This template builds a minimal, hardened, performance-tuned container image for UOJS using **Debian 12 (Bookworm) Slim** and **Node.js 26**, with a ready-to-use `compose.yaml` and Linux host kernel tuning profile.

## Quick start

### 1. Prerequisites

- [Docker](https://docs.docker.com/get-docker/) with Compose v2 (`docker compose`)
- Your **Ultima Online Classic** client files (UOJS reads maps, statics, and tiledata from them; they are not included in this repository)

### 2. Configure `.env`

```sh
cp .env.example .env
```

Edit `.env` and set `UOJS_CLIENT_DIR` to the folder holding your Ultima Online Classic files (`tiledata.mul`, `map0*.mul`/`.uop`, `radarcol.mul`, etc.):

```dotenv
# Linux example
UOJS_CLIENT_DIR=/opt/uo-client

# Windows (Docker Desktop) example
UOJS_CLIENT_DIR=D:/Games/Electronic Arts/Ultima Online Classic
```

### 3. Start UOJS

Pull the prebuilt multi-arch image (`linux/amd64`, `linux/arm64`) from GitHub Container Registry and start the container:

```sh
docker compose up -d
```

To build the image locally from source instead:

```sh
docker compose -f compose.yaml -f compose.build.yaml up -d --build
```

Check the startup log to get your first-admin creation code:

```sh
docker compose logs -f uojs
```

Look for:

```log
WARN  the login service has no admin yet: open its admin panel on port 2594 and create the first admin with the code XXXX-XXXX-XXXX
```

### 4. Complete setup in the admin panel

1. Open **<http://127.0.0.1:2594>** in your browser and create your first admin account with the code from the log.
2. In **Who logs in**, keep **Where players log in** set to `0.0.0.0` inside Docker (see [Networking inside Docker](#networking-inside-docker) below).
3. In **Add shards**, create your first shard on port **2596** (the default suggested by UOJS, already mapped in `compose.yaml`).
4. In the shard's setup under **The UO client folder**, click **`/client`** (auto-detected when your `UOJS_CLIENT_DIR` contains `tiledata.mul`), save, and fill the world.
5. Connect your game client (ClassicUO or the official client) to `127.0.0.1` port `2593`.

---

## Why Debian 12 (Bookworm) Slim?

| Choice | Why |
| --- | --- |
| **Debian 12 Bookworm Slim (glibc)** | Official Node.js Tier-1 Linux builds target glibc. UOJS relies on Node's built-in `node:sqlite`, `node:worker_threads` (off-thread WAL checkpoints), V8 JIT, and libuv — all benchmarked and tested on glibc. |
| **Why not Alpine (musl)?** | musl's 128 KB default worker-thread stack and allocator (`mallocng`) contention under multi-threaded SQLite/libuv workloads add risk and latency without a meaningful memory advantage once V8 heaps are considered. |
| **Distroless-grade hardening** | Stage 1 resolves workspace links (`npm ci --omit=dev --ignore-scripts`); Stage 2 starts from fresh `debian:bookworm-slim`, installs only `ca-certificates`, `libstdc++6`, `libatomic1`, and `tzdata`, patches with `apt-get upgrade`, copies only `/usr/local/bin/node` and `/app`, then removes `apt`, `dpkg`, all SUID/SGID bits, docs, and interactive shells (`/bin/sh`, `/bin/bash`, `/bin/dash`). |

---

## Security hardening

### Inside the container image (`Dockerfile`)

- **No shell, no package manager, no npm/yarn/corepack** in the final runtime layer.
- **Zero SUID/SGID binaries** (`find / -xdev -perm /6000 -type f -exec chmod a-s {} +`).
- **Locked root account** and dedicated unprivileged user `uojs` (`UID 1000`, `GID 1000`, `/usr/sbin/nologin`).
- **Immutable application code**: `/app` is owned by `root:root` with write bits stripped (`chmod -R a-w /app`).
- **Exec-form entrypoint and healthcheck** (`node /app/docker/entrypoint.mjs` and `node /app/docker/healthcheck.mjs`): never invokes a shell.
- **Supply-chain safety**: `npm ci --omit=dev --ignore-scripts` installs zero third-party runtime packages and runs no lifecycle scripts.

### At container runtime (`compose.yaml`)

- `read_only: true` root filesystem; only `/data` (named volume) and a `64 MB` `noexec,nosuid,nodev` `/tmp` tmpfs are writable.
- `cap_drop: [ALL]` and `security_opt: [no-new-privileges:true]`.
- `init: true` (tini as PID 1) + `stop_grace_period: 45s` so `SIGTERM` cleanly saves every shard before exit.
- `pids_limit: 512` and explicit memory/CPU ceilings.
- Client files mounted **read-only** (`:ro`) at `/client`.
- Admin panel (`2594`) published on **`127.0.0.1` only** by default; internal shard service port (`2600`) is never published.
- Bounded JSON log rotation (`25m` x `5` files).

### Linux host hardening recommendations

For a public Linux VPS or dedicated server:

1. **Apply kernel hardening & network tuning**:
   ```sh
   sudo install -m 0644 docker/sysctl-uojs.conf /etc/sysctl.d/99-uojs.conf
   sudo sysctl --system
   ```
2. **Firewall (UFW example)**: allow only SSH, the UO login port (`2593/tcp`), your published shard ports (`2596:2599/tcp`), and HTTPS (`443/tcp`) if fronting the admin panel with TLS. Note that Docker manipulates `iptables` directly; binding sensitive ports to `127.0.0.1` in `compose.yaml` ensures they are never exposed externally.
3. **Never expose port 2594 directly to the internet.** The admin panel speaks plain HTTP. To access it remotely, terminate TLS in front of `127.0.0.1:2594` (for example with Caddy):
   ```caddyfile
   panel.example.com {
       reverse_proxy 127.0.0.1:2594
   }
   ```
   Then set `UOJS_PANEL_SECURE_COOKIES=true` and `UOJS_WEB_PROXY=127.0.0.1,172.16.0.0/12` in `.env` (or `panelSecureCookies: true` and `webProxy` in `/data/login.config.json`).
4. **Enable automatic security updates** (`unattended-upgrades` on Debian/Ubuntu) and consider **gVisor (`runsc`)** if running untrusted third-party scripts.

---

## OS & runtime performance tuning

UOJS runs a 50 ms game loop with on-demand UO map block reads and 1-second SQLite WAL flushes with off-thread checkpoints. This template applies the following optimizations:

- **Explicit V8 heap ceiling (`NODE_OPTIONS=--max-old-space-size=1536`)**: Inside a memory-limited container, Node defaults to ~50% of the cgroup memory limit, causing premature OOM or GC pauses on populated worlds. Setting `UOJS_HEAP_MB` to ~75–80% of `UOJS_MEMORY_LIMIT` (divided by the number of shards you run) keeps ticks smooth (1–6 ms).
- **glibc allocator tuning (`MALLOC_ARENA_MAX=2`)**: Prevents glibc from allocating `8 * cores` memory arenas across libuv and SQLite checkpoint worker threads, reducing RSS fragmentation.
- **Predictable threadpool (`UV_THREADPOOL_SIZE=4`)**: Matches `node:sqlite`, scrypt password hashing, and map block reads without oversubscribing CPU cores.
- **No disk swap stalls (`memswap_limit == mem_limit`)**: Keeps V8 heaps off slow disk swap. On a Linux host with **zswap** enabled (`zstd` or `lz4` compressor), you may raise `UOJS_MEMORY_SWAP_LIMIT` slightly for idle worlds.
- **File descriptor headroom (`nofile: 65536`)** and **container TCP sysctls** (`somaxconn=4096`, tuned keepalives).
- **Host Linux kernel (`docker/sysctl-uojs.conf`)**: Enables **BBR** + `fq` for lower game-packet tail latency, disables `tcp_slow_start_after_idle`, sets `vm.swappiness=10`, and lowers `vm.dirty_background_ratio=5` / `vm.dirty_ratio=10` for smooth SQLite WAL writeback.
- **Host storage**: Put Docker's data directory (`/var/lib/docker`) or `/data` on local NVMe/SSD (ext4/XFS/ZFS mounted with `noatime`). Avoid NFS/SMB for `/data` because SQLite WAL requires fast local `fsync` and POSIX locking.
- **Shared page cache for `/client`**: Mounting client files `:ro` lets the Linux page cache hold one copy of accessed map blocks in RAM shared across every shard.
- **Transparent Huge Pages (Linux host)**: Set `/sys/kernel/mm/transparent_hugepage/enabled` to `madvise` (the Debian default) rather than `always` to avoid compaction latency spikes during the 50 ms game tick.

### Sizing guide

| Workload | `UOJS_CPUS` | `UOJS_MEMORY_LIMIT` | `UOJS_HEAP_MB` |
| --- | ---: | ---: | ---: |
| 1 pre-AOS shard (testing / small group) | `1`–`2` | `1g`–`2g` | `768`–`1536` |
| 1 populated Endless Journey shard (up to ~500 players) | `2` | `2g` | `1536` |
| 2 populated Endless Journey shards | `4` | `4g` | `1536` |

*(Each shard runs in its own child Node process and inherits `NODE_OPTIONS`, so `UOJS_HEAP_MB` is the per-shard heap cap.)*

---

## Networking inside Docker

Because Docker forwards published host ports into the container's virtual network interface (not container loopback):

- **Inside the container**, `host` and `panelHost` in `/data/login.config.json` **must stay `0.0.0.0`**. (Do not select "This computer only" in the admin panel's setup wizard if it rewrites `host` to `127.0.0.1`, or host clients will not reach the container.)
- **On the host**, control who can connect with `.env`:
  - **Local play only** (default): `UOJS_BIND_ADDRESS=127.0.0.1` and `UOJS_PUBLIC_ADDRESS=127.0.0.1`.
  - **LAN or Internet**: set `UOJS_BIND_ADDRESS=0.0.0.0` and `UOJS_PUBLIC_ADDRESS=<your-lan-or-public-ipv4>`, recreate the container (`docker compose up -d`), update **Address players are sent to** in the admin panel's **Login service** settings (keeping **Where players log in** at `0.0.0.0`), forward TCP ports `2593` and `2596`–`2599` on your router/firewall, and turn off **Create accounts on first login** before opening to the public.

---

## Stopping, backing up, and updating

- **Graceful stop** (saves every shard's SQLite world before exiting):
  ```sh
  docker compose down
  ```
- **Update UOJS** (your `/data` volume with accounts, worlds, configs, and backups is preserved):
  ```sh
  docker compose pull
  docker compose up -d
  ```
  *(If building locally from source: `docker compose down && git pull && docker compose -f compose.yaml -f compose.build.yaml up -d --build`.)*
- **Inspect or back up `/data`**:
  UOJS creates automatic SQLite backups inside `/data/login-data/backups` and `/data/shards/<shard>/data/backups`. To archive the entire `uojs-data` volume while stopped:
  ```sh
  docker run --rm -v uojs-data:/data:ro -v "$PWD:/backup" debian:bookworm-slim \
    tar -czf /backup/uojs-data-backup.tar.gz -C /data .
  ```
- **Using a Linux host bind mount instead of a named volume**:
  If you prefer `./data:/data` on Linux, pre-create it owned by UID/GID `1000`:
  ```sh
  mkdir -p data && sudo chown -R 1000:1000 data && chmod 0750 data
  ```
