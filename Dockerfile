# syntax=docker/dockerfile:1.7
#
# Hardened, performance-tuned container image for UOJS.
#
# Base OS choice: Debian 12 (Bookworm) Slim (glibc).
#   - Official Node.js Tier-1 Linux builds target glibc; avoiding Alpine/musl
#     prevents 128 KB worker-thread stack limits and multi-threaded allocator
#     contention across node:sqlite WAL checkpoint workers and libuv.
#   - Multi-stage build strips npm, yarn, corepack, apt, dpkg, SUID/SGID bits,
#     docs, and interactive shells from the runtime image (distroless-grade
#     attack surface while retaining UID 1000, glibc, libatomic1, and tzdata).
#   - jemalloc is preloaded in place of glibc's malloc: glibc keeps memory a
#     shard has freed, and with 500 players a shard settled about 280 MB lower
#     under jemalloc, at the same speed.
#
# Build from the repository root:
#   docker build --build-arg UOJS_COMMIT=$(git rev-parse HEAD) -t uojs:local .
#   docker build --build-arg NODE_VERSION=26.15.0 -t uojs:26.15.0 .

ARG NODE_VERSION=26

# ---------------------------------------------------------------------------
# Stage 1: Resolve workspace links and stage runtime application files
# ---------------------------------------------------------------------------
FROM node:${NODE_VERSION}-bookworm-slim AS builder

WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY protocol/package.json protocol/
COPY client/package.json client/
COPY server/package.json server/

# Production workspace links only; disable lifecycle scripts for supply-chain safety.
RUN npm ci --omit=dev --ignore-scripts

COPY protocol/src protocol/src
COPY server/src server/src
COPY server/scripts server/scripts
COPY server/web server/web
COPY server/content server/content

# Remove write permissions on application files so /app is immutable to UID 1000
# even if the container is started without --read-only.
RUN chmod -R a-w /app

# ---------------------------------------------------------------------------
# Stage 2: Minimal, hardened Debian Bookworm Slim runtime
# ---------------------------------------------------------------------------
FROM debian:bookworm-slim AS runtime

LABEL org.opencontainers.image.title="UOJS" \
      org.opencontainers.image.description="Ultima Online server emulator in TypeScript" \
      org.opencontainers.image.licenses="GPL-2.0-only" \
      org.opencontainers.image.source="https://github.com/UOJS/UOJS-Server"

# Apply latest OS security updates, install minimal C++/TLS/timezone runtime libs,
# create an unprivileged UID/GID 1000 account, strip all SUID/SGID bits, and
# remove package managers, caches, docs, and interactive shells in a single layer.
RUN set -eux; \
    export DEBIAN_FRONTEND=noninteractive; \
    apt-get update; \
    apt-get upgrade -y --no-install-recommends; \
    apt-get install -y --no-install-recommends \
      ca-certificates \
      libatomic1 \
      libjemalloc2 \
      libstdc++6 \
      tzdata; \
    ln -s "$(find /usr/lib -name libjemalloc.so.2 | head -n 1)" /usr/local/lib/libjemalloc.so.2; \
    test -e /usr/local/lib/libjemalloc.so.2; \
    groupadd --gid 1000 --system uojs; \
    useradd --uid 1000 --gid 1000 --system --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin uojs; \
    passwd -l root; \
    mkdir -p /app /data/login-data /data/shards /client; \
    chown -R 1000:1000 /data; \
    chmod 0750 /data /data/login-data /data/shards; \
    chown root:root /client; \
    chmod 0555 /client; \
    find / -xdev -perm /6000 -type f -exec chmod a-s {} +; \
    rm -rf \
      /var/lib/apt/lists/* \
      /var/cache/apt/* \
      /var/log/* \
      /tmp/* \
      /var/tmp/* \
      /usr/share/doc/* \
      /usr/share/man/* \
      /usr/share/info/* \
      /usr/share/lintian/* \
      /usr/bin/apt* \
      /usr/bin/dpkg* \
      /var/lib/dpkg \
      /etc/apt; \
    rm -f /bin/sh /bin/bash /bin/dash /usr/bin/sh /usr/bin/bash /usr/bin/dash

# Copy only the Node.js binary (no npm, npx, yarn, corepack, or headers) and /app.
COPY --from=builder --chown=root:root /usr/local/bin/node /usr/local/bin/node
COPY --from=builder --chown=root:root /app /app

# OS & runtime performance defaults (see compose.yaml):
# - LD_PRELOAD puts jemalloc under Node and every shard it starts (each shard inherits it).
#   The link in /usr/local/lib is made above, whichever architecture's folder Debian put it in.
# - NODE_OPTIONS sets an explicit V8 heap ceiling so Node does not default to 50% of cgroup RAM.
# - UV_THREADPOOL_SIZE=4 keeps libuv I/O + scrypt thread count predictable.
ENV NODE_ENV=production \
    LD_PRELOAD=/usr/local/lib/libjemalloc.so.2 \
    UV_THREADPOOL_SIZE=4 \
    NODE_OPTIONS="--max-old-space-size=1536" \
    TZ=UTC

# The commit the image is built from, which the admin panel shows as its version. Given last, so a
# new commit leaves the layers above as they are.
ARG UOJS_COMMIT=""
ENV UOJS_COMMIT=${UOJS_COMMIT}

STOPSIGNAL SIGTERM

# Numeric UID:GID satisfies runAsNonRoot policies without needing /etc/passwd lookup.
USER 1000:1000
WORKDIR /app/server

# 2593: login, 2594: admin panel (publish on 127.0.0.1 only), 2595: optional API, 2596-2599: shards
EXPOSE 2593 2594 2595 2596 2597 2598 2599

VOLUME ["/data"]

# Exec-form healthcheck and entrypoint: zero shell required at runtime.
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "/app/server/src/docker/healthcheck.ts"]

ENTRYPOINT ["node", "/app/server/src/docker/entrypoint.ts"]
CMD ["--config", "/data/login.config.json"]
